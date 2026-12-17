/**
 * Links the photos in data/images/ to products.
 *
 *   pnpm catalog:attach-images            (files in data/images/)
 *   pnpm catalog:attach-images --dir path
 *
 * File names: data/images/README.md (EAN or brand-name slug; "-sklad" = ingredient list, "-obf" =
 * Open Beauty Facts copy). JPEG, PNG or WebP, max 5 MB. Sets own_image, own_label_image and
 * obf_image and clears them for files that are gone; our own photo always wins. Also writes the
 * addresses and credits from data/obf-photos.json, then refreshes the photo reports and
 * data/images/PHOTO-SLOTS.md. Files listed in unconfirmed.sha256 are never linked.
 */
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  statSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/src/generated/prisma/client';
import { loadDatabaseUrl } from './catalog/download';
import {
  extensionMatches,
  imageSlot,
  imageTarget,
  imageType,
  productSlug,
  type ImageSlot,
} from './catalog/images';
import { applyObfPhotos, readObfPhotos } from './catalog/obf-photos';
import { savePhotoReports } from './catalog/photo-report';
import { readTeamFile, saveTeamReport } from './catalog/team';

const root = resolve(__dirname, '..');
const MAX_BYTES = 5 * 1024 * 1024;
const WARN_BYTES = 1.5 * 1024 * 1024;

function head(path: string): Uint8Array {
  const fd = openSync(path, 'r');
  const buf = Buffer.alloc(16);
  readSync(fd, buf, 0, 16, 0);
  closeSync(fd);
  return buf;
}

/** Points the column at the files and clears it where the file is gone. */
async function link(
  prisma: PrismaClient,
  column: 'ownImage' | 'ownLabelImage' | 'obfImage',
  files: ReadonlyMap<number, string>,
): Promise<{ set: number; cleared: number }> {
  let set = 0;
  for (const [id, file] of files) {
    const r = await prisma.product.updateMany({
      // NULL-safe "is different" (NOT (own_image = x) is NULL for products without a photo)
      where: { id, OR: [{ [column]: null }, { [column]: { not: file } }] },
      data: { [column]: file },
    });
    set += r.count;
  }
  const cleared = await prisma.product.updateMany({
    where: { [column]: { not: null }, id: { notIn: [...files.keys()] } },
    data: { [column]: null },
  });
  return { set, cleared: cleared.count };
}

/** sha256 of files we must not use until we know who took them (DECISIONS D-83). */
function unconfirmed(dir: string): Set<string> {
  const path = resolve(dir, 'unconfirmed.sha256');
  if (!existsSync(path)) return new Set();
  return new Set(readFileSync(path, 'utf8').match(/^[0-9a-f]{64}/gm) ?? []);
}

/** Names git would silently leave out of a commit. */
function ignoredNames(dir: string): Set<string> {
  const path = resolve(dir, '.gitignore');
  if (!existsSync(path)) return new Set();
  return new Set(
    readFileSync(path, 'utf8')
      .split('\n')
      .filter((l) => l.startsWith('/'))
      .map((l) => l.slice(1).trim()),
  );
}

async function main(): Promise<void> {
  const i = process.argv.indexOf('--dir');
  const dir = resolve(i >= 0 ? process.argv[i + 1]! : resolve(root, 'data/images'));
  const files = readdirSync(dir).filter((f) => !f.startsWith('.') && !/\.(md|sha256)$/.test(f));
  const blocked = unconfirmed(dir);
  const ignored = ignoredNames(dir);
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: loadDatabaseUrl(root) }),
  });
  const problems: string[] = [];
  const warnings: string[] = [];
  try {
    const photos = readObfPhotos(resolve(root, 'data/obf-photos.json'));
    const credited = await applyObfPhotos(prisma, photos);

    const bySlug = new Map<string, number[]>();
    for (const p of await prisma.product.findMany({
      where: { source: 'curated' },
      select: { id: true, name: true, brand: { select: { name: true } } },
    })) {
      const slug = productSlug(p.brand?.name ?? null, p.name);
      bySlug.set(slug, [...(bySlug.get(slug) ?? []), p.id]);
    }

    // product id → file
    const wanted: Record<ImageSlot, Map<number, string>> = {
      front: new Map(),
      label: new Map(),
      obf: new Map(),
    };
    let held = 0;
    for (const file of files.sort()) {
      const target = imageTarget(file);
      if (!target) {
        problems.push(`${file}: nazwa to nie EAN ani marka-nazwa produktu (np. 5901234123457.jpg)`);
        continue;
      }
      const path = resolve(dir, file);
      const size = statSync(path).size;
      const type = imageType(head(path));
      if (!type || !extensionMatches(file, type)) {
        problems.push(`${file}: to nie jest plik ${file.split('.').pop()} (JPEG / PNG / WebP)`);
        continue;
      }
      if (
        blocked.size &&
        size <= MAX_BYTES &&
        blocked.has(createHash('sha256').update(readFileSync(path)).digest('hex'))
      ) {
        held++;
        continue;
      }
      if (size > MAX_BYTES) {
        problems.push(`${file}: ${(size / 1e6).toFixed(1)} MB — zmniejsz do < 5 MB`);
        continue;
      }
      if (size > WARN_BYTES)
        warnings.push(`${file}: ${(size / 1e6).toFixed(1)} MB — warto zmniejszyć`);

      const slot = imageSlot(file);
      if (slot === 'obf' && !(target.kind === 'ean' && photos[target.ean])) {
        problems.push(`${file}: zdjęcia z OBF nie ma w data/obf-photos.json (brak źródła)`);
        continue;
      }
      let where: { barcode: string } | { id: number };
      if (target.kind === 'slug') {
        const ids = target.slugs.map((x) => bySlug.get(x)).find((x) => x !== undefined) ?? [];
        if (ids.length !== 1) {
          problems.push(
            ids.length
              ? `${file}: kilka produktów o tej samej marce i nazwie`
              : `${file}: brak produktu o takiej nazwie (lista nazw: PHOTO-SLOTS.md)`,
          );
          continue;
        }
        where = { id: ids[0]! };
      } else {
        where = target.kind === 'ean' ? { barcode: target.ean } : { id: target.id };
        if (target.kind === 'id')
          warnings.push(`${file}: id jest inne w każdej bazie — użyj nazwy z PHOTO-SLOTS.md`);
      }
      const product = await prisma.product.findUnique({ where, select: { id: true } });
      if (!product) {
        problems.push(
          `${file}: brak produktu z ${target.kind === 'ean' ? `EAN ${target.ean}` : 'tym id'}`,
        );
        continue;
      }
      if (slot !== 'obf' && ignored.has(file))
        warnings.push(`${file}: git ignoruje tę nazwę — usuń jej wiersz z data/images/.gitignore`);
      const linked = wanted[slot];
      const other = linked.get(product.id);
      if (other) {
        problems.push(
          `${file}: produkt ${product.id} ma już zdjęcie ${other} — zostawiamy pierwsze`,
        );
        continue;
      }
      linked.set(product.id, file);
    }

    const front = await link(prisma, 'ownImage', wanted.front);
    const label = await link(prisma, 'ownLabelImage', wanted.label);
    const obf = await link(prisma, 'obfImage', wanted.obf);
    await saveTeamReport(prisma, root, readTeamFile(root));
    const status = await savePhotoReports(prisma, root);
    const n = (name: string, files: Map<number, string>, r: { set: number; cleared: number }) =>
      `${files.size} ${name} (${r.set} changed, ${r.cleared} removed)`;
    console.log(
      `${files.length} files: ${n('own photos', wanted.front, front)}, ` +
        `${n('ingredient lists', wanted.label, label)}, ${n('OBF copies', wanted.obf, obf)}, ` +
        `${held} held back (unconfirmed origin), ${problems.length} skipped`,
    );
    console.log(`OBF addresses written to ${credited} products.`);
    for (const [group, c] of Object.entries(status))
      console.log(`${group}: ${c.own} own, ${c.obf} OBF, ${c.placeholder} placeholder`);
    for (const w of warnings) console.log(`  uwaga: ${w}`);
    for (const p of problems) console.log(`  pominięte: ${p}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
