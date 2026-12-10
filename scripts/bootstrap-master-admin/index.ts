import { loadConfig } from '../../backend/src/config/env.js';
import { createSupabaseClients } from '../../backend/src/config/supabase.js';
import {
  InMemoryAuthRepository,
  SupabaseAuthRepository,
} from '../../backend/src/repositories/authRepository.js';
import { MasterAdminService } from '../../backend/src/services/masterAdminService.js';

function parseCliArg(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

async function runBootstrap() {
  const config = loadConfig();
  const secret =
    parseCliArg('secret') ??
    process.env.MASTER_ADMIN_BOOTSTRAP_SECRET ??
    config.MASTER_ADMIN_BOOTSTRAP_SECRET;

  if (!config.MASTER_ADMIN_EMAIL) {
    throw new Error('MASTER_ADMIN_EMAIL must be set in backend/.env');
  }

  const supabase = createSupabaseClients(config);
  const repo =
    config.hasSupabaseCredentials && supabase
      ? new SupabaseAuthRepository(supabase.admin)
      : new InMemoryAuthRepository();

  const service = new MasterAdminService(config, repo, supabase);

  const profile = await service.bootstrapMasterAdmin({
    bootstrapSecret: secret ?? '',
    fullName: config.MASTER_ADMIN_NAME,
    email: config.MASTER_ADMIN_EMAIL,
    countryCode: config.MASTER_ADMIN_COUNTRY_CODE,
    phoneNumber: config.MASTER_ADMIN_PHONE || undefined,
  });

  console.info('Master Admin bootstrap completed successfully:');
  console.info(`  ID: ${profile.id}`);
  console.info(`  Name: ${profile.fullName}`);
  console.info(`  Email: ${profile.email}`);
  console.info(`  Role: ${profile.role}`);
}

runBootstrap().catch((err) => {
  console.error('Master Admin bootstrap failed:', (err as Error).message);
  process.exit(1);
});
