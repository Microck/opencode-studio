import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { Context, Effect } from "effect";
export const ConfigFiles = Context.Service("OpenCodeStudio/CliConfigFiles");
function storageError(cause) {
    return { kind: "StorageError", status: 500, message: cause instanceof Error ? cause.message : String(cause) };
}
const invalid = (message) => ({ kind: "InputError", status: 400, message });
export const nodeConfigFiles = (atomicWrite) => ({
    read: (file) => Effect.try({
        try: () => existsSync(file) ? readFileSync(file, "utf8") : undefined,
        catch: storageError
    }),
    commit: (file, contents) => Effect.try({
        try: () => {
            mkdirSync(dirname(file), { recursive: true });
            atomicWrite(file, contents);
        },
        catch: storageError
    })
});
export const readCliConfig = (file) => Effect.gen(function* () {
    const fs = yield* ConfigFiles;
    const content = yield* fs.read(file);
    return content === undefined
        ? { content: "{}\n", exists: false, revision: null }
        : { content, exists: true, revision: createHash("sha256").update(content).digest("hex") };
});
const validate = (body) => Effect.gen(function* () {
    if (typeof body !== "object" || body === null || !("content" in body)
        || typeof body.content !== "string" || !Object.hasOwn(body, "revision")) {
        return yield* Effect.fail(invalid("Content and revision are required"));
    }
    const content = body.content;
    const parsed = yield* Effect.try({
        try: () => JSON.parse(content),
        catch: () => invalid("Invalid JSON")
    });
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return yield* Effect.fail(invalid("CLI configuration must be a JSON object"));
    }
    return { content, revision: body.revision };
});
export const writeCliConfig = (file, body) => Effect.gen(function* () {
    const { content, revision } = yield* validate(body);
    const previous = yield* readCliConfig(file);
    if (previous.revision !== revision) {
        return yield* Effect.fail({
            kind: "StaleConfig", status: 409, message: "CLI configuration changed on disk. Reload before saving."
        });
    }
    const fs = yield* ConfigFiles;
    yield* fs.commit(file, content);
    return yield* readCliConfig(file);
});
export function responseFor(job, files) {
    const context = Context.make(ConfigFiles, files);
    return Effect.runSync(Effect.match(Effect.provideContext(job, context), {
        onSuccess: (body) => ({ status: 200, body }),
        onFailure: ({ status, message }) => ({ status, body: { error: message } }),
    }));
}
