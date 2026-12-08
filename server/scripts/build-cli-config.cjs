const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'lib', 'typed', 'cli-config.mjs');
const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-cli-config-build-'));

try {
    execFileSync(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '-p', path.join(root, 'tsconfig.cli-config.json'),
        '--outDir', outputDir
    ], { cwd: root, stdio: 'inherit' });

    const generated = fs.readFileSync(path.join(outputDir, 'cli-config.mjs'));
    if (process.argv.includes('--check')) {
        if (!fs.existsSync(destination) || !fs.readFileSync(destination).equals(generated)) {
            console.error('Generated CLI config code is stale. Run npm run build:cli-config in server/.');
            process.exitCode = 1;
        }
    } else {
        fs.writeFileSync(destination, generated);
    }
} finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
}
