[CmdletBinding()]
param([switch]$ConfirmReset)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

if (!$ConfirmReset) {
  throw 'Pass -ConfirmReset to replace the isolated owner demo with its seeded snapshot.'
}

$container = 'supabase_db_striva-phase0-native'
$demoDatabase = 'striva_owner_demo_20261208'
$snapshot = '/tmp/striva-owner-demo-seeded-20261208.dump'
$marker = docker exec $container psql -X -U supabase_admin -d $demoDatabase -At -v ON_ERROR_STOP=1 -c 'SELECT public.striva_owner_demo_guard()'
if ($marker -ne $demoDatabase) {
  throw 'The isolated demo database marker did not match.'
}

$archive = docker exec $container pg_restore --list $snapshot
if (!($archive -match ('dbname: ' + [regex]::Escape($demoDatabase) + '$')) -or
    !($archive -match 'FUNCTION public striva_owner_demo_guard\(\)')) {
  throw 'The seeded archive does not belong to the isolated demo.'
}

docker exec $container dropdb -U supabase_admin --force $demoDatabase
docker exec $container createdb -U supabase_admin -T template0 $demoDatabase
docker exec $container pg_restore -U supabase_admin -d $demoDatabase --exit-on-error $snapshot
$restored = docker exec $container psql -X -U supabase_admin -d $demoDatabase -At -v ON_ERROR_STOP=1 -c 'SELECT public.striva_owner_demo_guard(), (SELECT count(*) FROM public.organizations), (SELECT count(*) FROM auth.users)'
if ($restored -ne "$demoDatabase|2|4") {
  throw 'The demo archive did not restore the expected two gyms and four staff accounts.'
}

$portalPresent = docker exec $container psql -X -U supabase_admin -d $demoDatabase -At -v ON_ERROR_STOP=1 -c "SELECT to_regclass('public.gym_member_portal_links') IS NOT NULL"
if ($portalPresent -eq 'f') {
  $portalMigration = Join-Path $PSScriptRoot '../supabase/migrations/20261211092719_gym_member_portal.sql'
  Get-Content -LiteralPath $portalMigration -Raw | docker exec -i $container psql -X -U supabase_admin -d $demoDatabase -v ON_ERROR_STOP=1
}
docker restart striva-owner-demo-auth striva-owner-demo-rest | Out-Null
Write-Host 'The STRIVA owner demo is back at its seeded baseline. Sign in again before the next walkthrough.'
