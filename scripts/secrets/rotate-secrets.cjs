#!/usr/bin/env node

/**
 * Automated Secrets Rotation Script
 * Generates cryptographically secure keys (ES256 keypair with kid, refresh/session/backup secrets)
 * and synchronizes them with Render REST API using pointwise PUT /env-vars/{envVarKey}
 * across the 4 backend roles (core, messenger, reels, music) and the API gateway.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const https = require('https');

const DRY_RUN = process.argv.includes('--dry-run');

function generateSecureSecret(length = 32) {
  return crypto.randomBytes(length).toString('hex');
}

function generateEs256KeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  return {
    kid: `es256-${Date.now()}`,
    publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

function renderRequest(method, apiPath, apiKey, payload) {
  return new Promise((resolve, reject) => {
    const body = payload !== undefined ? JSON.stringify(payload) : null;
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    };
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = https.request(`https://api.render.com/v1${apiPath}`, { method, headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data ? JSON.parse(data) : null);
        } else if (res.statusCode === 404 && method === 'GET') {
          resolve(null);
        } else {
          const safeBody = String(data).replace(/[\r\n]/g, '');
          reject(new Error(`HTTP ${res.statusCode}: ${safeBody}`));
        }
      });
    });

    req.on('error', (err) => {
      const safeMsg = String(err && err.message ? err.message : err).replace(/[\r\n]/g, '');
      reject(new Error(safeMsg));
    });

    if (body !== null) req.write(body);
    req.end();
  });
}

async function upsertEnvVar(serviceId, apiKey, key, value) {
  await renderRequest(
    'PUT',
    `/services/${encodeURIComponent(serviceId)}/env-vars/${encodeURIComponent(key)}`,
    apiKey,
    { value },
  );
}

async function fetchExistingPublicKey(serviceId, apiKey) {
  const res = await renderRequest(
    'GET',
    `/services/${encodeURIComponent(serviceId)}/env-vars/JWT_ACCESS_PUBLIC_KEY`,
    apiKey,
  );
  return res && typeof res.value === 'string' ? res.value : null;
}

function resolveServiceTargets() {
  const targets = {
    core: process.env.RENDER_CORE_SERVICE_ID || process.env.RENDER_SERVICE_ID || '',
    messenger: process.env.RENDER_MESSENGER_SERVICE_ID || '',
    reels: process.env.RENDER_REELS_SERVICE_ID || '',
    music: process.env.RENDER_MUSIC_SERVICE_ID || '',
    gateway: process.env.RENDER_GATEWAY_SERVICE_ID || '',
  };
  return Object.entries(targets).filter(([, id]) => Boolean(id));
}

async function rotateSecrets() {
  console.log('🔄 Starting Automated Secret Rotation Procedure...');

  const es256 = generateEs256KeyPair();
  const sharedSecrets = {
    JWT_REFRESH_SECRET: generateSecureSecret(32),
    BACKUP_ENCRYPTION_KEY: generateSecureSecret(32),
    SESSION_SECRET: generateSecureSecret(32),
  };

  console.log(
    `🔑 Generated ES256 keypair (kid: ${es256.kid}) and ${Object.keys(sharedSecrets).length} symmetric secrets.`,
  );

  if (DRY_RUN) {
    console.log(
      '\n🔍 [DRY RUN] Secrets generated successfully. No live external API calls or file mutations performed.',
    );
    return;
  }

  // Update .env.example if missing keys (metadata only, no secret values)
  const envExamplePath = path.join(__dirname, '..', '..', '.env.example');
  const expectedKeys = [
    'JWT_ACCESS_KEY_ID',
    'JWT_ACCESS_PUBLIC_KEY',
    'JWT_ACCESS_PUBLIC_KEY_PREVIOUS',
    'JWT_ACCESS_PRIVATE_KEY',
    ...Object.keys(sharedSecrets),
  ];
  try {
    let content = fs.readFileSync(envExamplePath, 'utf8');
    let updated = false;
    for (const key of expectedKeys) {
      if (!content.includes(key)) {
        content += `\n${key}=your_${key.toLowerCase()}_value`;
        updated = true;
      }
    }
    if (updated) {
      fs.writeFileSync(envExamplePath, content, 'utf8');
      console.log('  ✓ Updated .env.example key references.');
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      const safeErrorMessage = String(err && err.message ? err.message : err).replace(
        /[\r\n]/g,
        '',
      );
      console.warn(`  ⚠️ Could not update .env.example: ${safeErrorMessage}`);
    }
  }

  const renderApiKey = process.env.RENDER_API_KEY;
  const targets = resolveServiceTargets();

  if (!renderApiKey || targets.length === 0) {
    console.log(
      'ℹ️ RENDER_API_KEY or Render service IDs not set. Rotated secrets generated locally.',
    );
    return;
  }

  // Read previous public key from core (if available) for dual-key grace period
  const coreEntry = targets.find(([role]) => role === 'core');
  const previousPublicKey = coreEntry
    ? await fetchExistingPublicKey(coreEntry[1], renderApiKey)
    : null;

  // 1. Roll out public keys & grace-period secrets to all services BEFORE switching private key on core
  const nonCoreTargets = targets.filter(([role]) => role !== 'core');
  for (const [role, serviceId] of [...nonCoreTargets, ...(coreEntry ? [coreEntry] : [])]) {
    console.log(`🚀 Synchronizing rotated secrets to ${role} (${serviceId})...`);
    const vars = {
      JWT_ACCESS_KEY_ID: es256.kid,
      JWT_ACCESS_PUBLIC_KEY: es256.publicKey,
    };
    if (previousPublicKey) {
      vars.JWT_ACCESS_PUBLIC_KEY_PREVIOUS = previousPublicKey;
    }
    if (role !== 'gateway') {
      vars.SESSION_SECRET = sharedSecrets.SESSION_SECRET;
    }
    if (role === 'core') {
      vars.JWT_ACCESS_PRIVATE_KEY = es256.privateKey;
      // Dual-key grace for JWT_REFRESH_SECRET: preserve previous if present, or rotate safely
      if (process.env.JWT_REFRESH_SECRET_CURRENT) {
        vars.JWT_REFRESH_SECRET_PREVIOUS = process.env.JWT_REFRESH_SECRET_CURRENT;
      }
      vars.JWT_REFRESH_SECRET = sharedSecrets.JWT_REFRESH_SECRET;
      // Do not overwrite BACKUP_ENCRYPTION_KEY without archiving the old key
      if (process.env.BACKUP_ENCRYPTION_KEY_ARCHIVE_CONFIRMED === 'true') {
        vars.BACKUP_ENCRYPTION_KEY = sharedSecrets.BACKUP_ENCRYPTION_KEY;
      } else {
        console.log(
          '  ⚠️ Skipping BACKUP_ENCRYPTION_KEY overwrite (set BACKUP_ENCRYPTION_KEY_ARCHIVE_CONFIRMED=true after archiving old key).',
        );
      }
    }

    for (const [key, value] of Object.entries(vars)) {
      await upsertEnvVar(serviceId, renderApiKey, key, value);
    }
    console.log(`  ✓ Updated ${Object.keys(vars).length} env vars on ${role}.`);
  }

  console.log('✅ Secrets successfully rotated and synchronized across all configured services!');
}

rotateSecrets().catch((err) => {
  const safeMsg = String(err && err.message ? err.message : err).replace(/[\r\n]/g, '');
  console.error(`❌ Secret rotation failed: ${safeMsg}`);
  process.exit(1);
});
