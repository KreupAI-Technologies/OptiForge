import fs from 'fs';
import path from 'path';

/** U+FFFD is what is left of a character that was saved in the wrong encoding; users see a black diamond. */
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const full = path.join(dir, f.name);
    return f.isDirectory() ? files(full) : /\.tsx?$/.test(f.name) ? [full] : [];
  });

it('no source file holds a character lost in encoding', () => {
  const root = path.resolve(__dirname, '..');
  const lost = String.fromCharCode(0xfffd);
  const broken = files(root).filter((f) => fs.readFileSync(f, 'utf8').includes(lost));
  expect(broken.map((f) => path.relative(root, f))).toEqual([]);
});
