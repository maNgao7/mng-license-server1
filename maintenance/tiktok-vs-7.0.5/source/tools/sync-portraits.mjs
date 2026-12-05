import fs from 'node:fs';
const root = new URL('../public/', import.meta.url);
const helper = fs.readFileSync(new URL('portrait-loader.js', root), 'utf8').trim();
for (const name of ['widget.html', 'widget-vs.html', 'widget-leaderboard.html']) {
    const file = new URL(name, root);
    const source = fs.readFileSync(file, 'utf8');
    const start = source.indexOf('// Decode upgrades offscreen;');
    const finish = source.indexOf('\n}\n', start) >= 0 ? source.indexOf('\n}\n', start) + 3 : source.indexOf('\r\n}\r\n', start) + 5;
    if (start < 0 || finish <= start) throw Error('Missing portrait helper in ' + name);
    fs.writeFileSync(file, source.slice(0, start) + '// Decode upgrades offscreen; standalone portrait loader.\n' + helper + '\n' + source.slice(finish));
}
