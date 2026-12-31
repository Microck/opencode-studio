import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { Context, Effect } from "effect";

export interface CliConfigSnapshot {
    readonly content: string;
    readonly exists: boolean;
    readonly revision: string | null;
}

type InputError = { readonly kind: "InputError"; readonly status: 400; readonly message: string };
type StaleConfig = { readonly kind: "StaleConfig"; readonly status: 409; readonly message: string };
type StorageError = { readonly kind: "StorageError"; readonly status: 500; readonly message: string };
type ConfigError = InputError | StaleConfig | StorageError;

export interface ConfigFiles {
    readonly read: (file: string) => Effect.Effect<string | undefined, StorageError>;
    readonly commit: (file: string, contents: string) => Effect.Effect<void, StorageError>;
}
export const ConfigFiles = Context.Service<ConfigFiles>("OpenCodeStudio/CliConfigFiles");

function storageError(cause: unknown): StorageError {
    return { kind: "StorageError", status: 500, message: cause instanceof Error ? cause.message : String(cause) };
}

const invalid = (message: string): InputError => ({ kind: "InputError", status: 400, message });

export const nodeConfigFiles = (atomicWrite: (file: string, data: string) => void): ConfigFiles => ({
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

export const readCliConfig = (file: string) => Effect.gen(function* () {
    const fs = yield* ConfigFiles;
    const content = yield* fs.read(file);
    return content === undefined
        ? { content: "{}\n", exists: false, revision: null } satisfies CliConfigSnapshot
        : { content, exists: true, revision: createHash("sha256").update(content).digest("hex") } satisfies CliConfigSnapshot;
});

const validate = (body: unknown) => Effect.gen(function* () {
    if (typeof body !== "object" || body === null || !("content" in body)
        || typeof body.content !== "string" || !Object.hasOwn(body, "revision")) {
        return yield* Effect.fail(invalid("Content and revision are required"));
    }
    const content = body.content;
    const parsed: unknown = yield* Effect.try({
        try: () => JSON.parse(content),
        catch: () => invalid("Invalid JSON")
    });
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return yield* Effect.fail(invalid("CLI configuration must be a JSON object"));
    }
    return { content, revision: (body as { revision?: unknown }).revision };
});

export const writeCliConfig = (file: string, body: unknown) => Effect.gen(function* () {
    const { content, revision } = yield* validate(body);
    const previous = yield* readCliConfig(file);
    if (previous.revision !== revision) {
        return yield* Effect.fail({
            kind: "StaleConfig", status: 409, message: "CLI configuration changed on disk. Reload before saving."
        } satisfies StaleConfig);
    }
    const fs = yield* ConfigFiles;
    yield* fs.commit(file, content);
    return yield* readCliConfig(file);
});

export type ConfigResponse =
    | { readonly status: 200; readonly body: CliConfigSnapshot }
    | { readonly status: 400 | 409 | 500; readonly body: { readonly error: string } };

export function responseFor(
    job: Effect.Effect<CliConfigSnapshot, ConfigError, ConfigFiles>,
    files: ConfigFiles,
): ConfigResponse {
    const context = Context.make(ConfigFiles, files);
    return Effect.runSync(Effect.match(Effect.provideContext(job, context), {
        onSuccess: (body): ConfigResponse => ({ status: 200, body }),
        onFailure: ({ status, message }): ConfigResponse => ({ status, body: { error: message } }),
    }));
}
