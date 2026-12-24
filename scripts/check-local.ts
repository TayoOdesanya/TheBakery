import { execFileSync } from 'node:child_process';
try {
  execFileSync('docker', ['info', '--format', '{{.ServerVersion}}'], { stdio: 'inherit' });
} catch {
  console.error(
    'Docker Desktop must be installed and running (Linux containers) before starting local Supabase.'
  );
  process.exit(1);
}
