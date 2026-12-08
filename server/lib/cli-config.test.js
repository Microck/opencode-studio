const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('v2 CLI settings preserve bytes and other files, and reject stale or invalid writes', async (t) => {
    const { readCliConfig, writeCliConfig, nodeConfigFiles, responseFor } = await import('./typed/cli-config.mjs');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-cli-config-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const file = path.join(directory, 'cli.json');
    const fsService = nodeConfigFiles(fs.writeFileSync);
    const read = () => responseFor(readCliConfig(file), fsService);
    const write = (payload) => responseFor(writeCliConfig(file, payload), fsService);

    fs.writeFileSync(path.join(directory, 'tui.json'), '{"theme":"old"}');
    fs.writeFileSync(path.join(directory, 'opencode.json'), '{"agents":{}}');
    assert.deepEqual(read(), { status: 200, body: { content: '{}\n', exists: false, revision: null } });
    assert.equal(fs.existsSync(file), false);
    const content = '{\r\n  "theme":"new", "custom":{"keep":"café"}\r\n}\r\n';
    const revision = crypto.createHash('sha256').update(content).digest('hex');
    const saved = { status: 200, body: { content, exists: true, revision } };
    assert.deepEqual(write({ content, revision: null }), saved);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(content));
    assert.deepEqual(write({ content: '{}', revision: null }), {
        status: 409,
        body: { error: 'CLI configuration changed on disk. Reload before saving.' }
    });
    for (const invalid of ['null', '[]', '{bad']) assert.equal(write({ content: invalid, revision }).status, 400);
    assert.equal(write({ content: '{}' }).status, 400);
    assert.deepEqual(read(), saved);
    assert.equal(fs.readFileSync(path.join(directory, 'tui.json'), 'utf8'), '{"theme":"old"}');
    assert.equal(fs.readFileSync(path.join(directory, 'opencode.json'), 'utf8'), '{"agents":{}}');

    const failingFiles = nodeConfigFiles(() => { throw new Error('test write failure'); });
    assert.deepEqual(responseFor(writeCliConfig(file, { content: '{}', revision }), failingFiles), {
        status: 500, body: { error: 'test write failure' }
    });
    assert.deepEqual(read(), saved);

    fs.writeFileSync(file, '{"changedExternally":true}');
    assert.equal(write({ content, revision }).status, 409);
    assert.equal(fs.readFileSync(file, 'utf8'), '{"changedExternally":true}');
});
