'use strict';
/**
 * Staging-only stand-in for the `argon2` npm package, used where the native addon cannot
 * load (the staging host's glibc is too old for its prebuilds and it cannot compile).
 * Backed by hash-wasm's WebAssembly Argon2. Produces and verifies the same PHC strings
 * ($argon2id$v=19$m=…,t=…,p=…$salt$hash), so hashes are interchangeable with the native one.
 * Covers the subset the API uses: hash(), verify() and the type constants.
 */
const { argon2d, argon2i, argon2id, argon2Verify } = require('hash-wasm');
const { randomBytes } = require('node:crypto');

const ARGON2D = 0;
const ARGON2I = 1;
const ARGON2ID = 2;
const IMPL = { [ARGON2D]: argon2d, [ARGON2I]: argon2i, [ARGON2ID]: argon2id };

async function hash(password, options = {}) {
  const fn = IMPL[options.type ?? ARGON2ID];
  if (!fn) throw new Error(`Unsupported argon2 type ${options.type}`);
  return fn({
    password,
    salt: options.salt ?? randomBytes(options.saltLength ?? 16),
    iterations: options.timeCost ?? 3,
    memorySize: options.memoryCost ?? 65536,
    parallelism: options.parallelism ?? 4,
    hashLength: options.hashLength ?? 32,
    secret: options.secret,
    outputType: 'encoded',
  });
}

async function verify(digest, password, options = {}) {
  try {
    return await argon2Verify({ hash: digest, password, secret: options.secret });
  } catch {
    return false;
  }
}

function needsRehash() {
  return false;
}

module.exports = {
  argon2d: ARGON2D,
  argon2i: ARGON2I,
  argon2id: ARGON2ID,
  hash,
  verify,
  needsRehash,
};
