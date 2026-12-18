-- Prevent identical package bytes from being uploaded more than once
-- to the same release and target platform. Different releases/platforms
-- remain independent, and a changed package hash is allowed.
create unique index if not exists application_builds_release_platform_sha256_key
  on public.application_builds (release_id, platform, sha256);
