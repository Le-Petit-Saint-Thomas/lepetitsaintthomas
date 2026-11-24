#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { echo "$1" >&2; exit 2; }
[[ $# == 2 ]] || fail 'Usage: deploy-service.sh <service> <repository@sha256:digest>'
service=$1
case "$service" in
  backend) repository=lepetitsaintthomas/backend; image_key=BACKEND_IMAGE ;;
  restaurant) repository=lepetitsaintthomas/web-restaurant; image_key=RESTAURANT_IMAGE ;;
  admin) repository=lepetitsaintthomas/web-admin; image_key=ADMIN_IMAGE ;;
  housing) repository=lepetitsaintthomas/web-housing; image_key=HOUSING_IMAGE ;;
  *) fail 'Unknown service' ;;
esac
[[ $2 == "$repository"@sha256:* && ${2#*@sha256:} =~ ^[0-9a-f]{64}$ ]] || fail 'Image must be the service repository and a sha256 digest'
candidate=$2
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
export LPST_ROOT=$root
[[ -d $root/state && -f $root/compose.yaml && ! -L $root/deploy.lock ]] || fail 'Runtime is not installed safely'
# Compose shell variables take precedence over --env-file. Saved refs are authoritative.
unset BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES

exec 9>"$root/deploy.lock"
flock -x 9
[[ -f $root/image-refs.env && ! -L $root/image-refs.env ]] || fail 'Missing regular image-refs.env'
declare -A refs=()
while IFS= read -r line || [[ -n $line ]]; do
  [[ -z $line || $line == \#* ]] && continue
  key=${line%%=*}; value=${line#*=}
  case "$key" in
    BACKEND_IMAGE) expected=lepetitsaintthomas/backend ;;
    RESTAURANT_IMAGE) expected=lepetitsaintthomas/web-restaurant ;;
    ADMIN_IMAGE) expected=lepetitsaintthomas/web-admin ;;
    HOUSING_IMAGE) expected=lepetitsaintthomas/web-housing ;;
    *) fail 'Unknown image state key' ;;
  esac
  [[ ! -v refs[$key] && $value == "$expected"@sha256:* && ${value#*@sha256:} =~ ^[0-9a-f]{64}$ ]] || fail 'Invalid or duplicate image state'
  refs[$key]=$value
done < "$root/image-refs.env"
for key in BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE; do
  [[ -v refs[$key] ]] || fail 'All four image references are required'
done
[[ ${#refs[@]} == 4 ]] || fail 'Expected four image references'
previous_image=${refs[$image_key]:-}

ref_metadata() {
  chmod 0600 -- "$1" || return 1
  # Root-run operational rollouts must not lock the deploy user's backup timer
  # out of Compose. The runtime directory defines the installation's owner.
  chown --reference="$root" -- "$1"
}

cleanup_images() {
  local rollback_tag=$repository:lpst-rollback current_id rollback_id rollback_image
  local retention_file=$root/state/image-retention-$service.env line key value
  local container_output container_image_output inventory listed_repository tag digest image_id extra reference
  local removed=0
  local -a containers=()
  local -A protected=() obsolete=() retention=()

  [[ ! -L $retention_file && ( ! -e $retention_file || -f $retention_file ) ]] || return 1
  if [[ -f $retention_file ]]; then
    while IFS= read -r line || [[ -n $line ]]; do
      [[ -z $line || $line == \#* ]] && continue
      [[ $line == *=* ]] || return 1
      key=${line%%=*}; value=${line#*=}
      case "$key" in CURRENT_IMAGE|ROLLBACK_IMAGE) ;; *) return 1 ;; esac
      [[ ! -v retention[$key] ]] || return 1
      if [[ $key != ROLLBACK_IMAGE || -n $value ]]; then
        [[ $value == "$repository"@sha256:* && ${value#*@sha256:} =~ ^[0-9a-f]{64}$ ]] || return 1
      fi
      retention[$key]=$value
    done < "$retention_file"
    [[ ${#retention[@]} == 2 && ${retention[CURRENT_IMAGE]} != "${retention[ROLLBACK_IMAGE]}" ]] || return 1
  fi
  if [[ $previous_image != "$candidate" ]]; then
    rollback_image=$previous_image
    if [[ -v retention[CURRENT_IMAGE] && ${retention[CURRENT_IMAGE]} != "$previous_image" ]]; then
      # Committed refs can belong to a candidate interrupted before health.
      # Retain the last proven healthy image, rather than that uncertain writer.
      rollback_image=${retention[CURRENT_IMAGE]}
      [[ $rollback_image != "$candidate" ]] || rollback_image=${retention[ROLLBACK_IMAGE]}
    fi
    # Persist the rollback identity before tagging or querying Docker so failed
    # cleanup can be retried. Publish only after the candidate passed health.
    printf 'CURRENT_IMAGE=%s\nROLLBACK_IMAGE=%s\n' "$candidate" "$rollback_image" > "$transaction/retention.env" || return 1
    ref_metadata "$transaction/retention.env" || return 1
    mv -f -- "$transaction/retention.env" "$retention_file" || return 1
  else
    if [[ ! -v retention[CURRENT_IMAGE] || ${retention[CURRENT_IMAGE]} != "$candidate" ]]; then
      echo "$service rollback not recorded for the current image; cleanup deferred until an image change or reviewed retention bootstrap" >&2
      return 0
    fi
    rollback_image=${retention[ROLLBACK_IMAGE]}
  fi

  current_id=$(docker image inspect --format '{{.Id}}' "$candidate") || return 1
  [[ $current_id =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
  protected[$current_id]=1
  if [[ -n $rollback_image ]]; then
    docker image tag "$rollback_image" "$rollback_tag" || return 1
    rollback_id=$(docker image inspect --format '{{.Id}}' "$rollback_tag") || return 1
    [[ $rollback_id =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
    protected[$rollback_id]=1
  fi

  # Protect every container, including stopped workers and qualification jobs.
  # Use actual image IDs: a container's original tag may have moved since boot.
  container_output=$(docker container ls --all --quiet) || return 1
  if [[ -n $container_output ]]; then
    mapfile -t containers <<< "$container_output"
    container_image_output=$(docker container inspect --format '{{.Image}}' "${containers[@]}") || return 1
    while IFS= read -r image_id; do
      [[ $image_id =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
      protected[$image_id]=1
    done <<< "$container_image_output"
  fi

  inventory=$(docker image ls --digests --no-trunc --format '{{.Repository}} {{.Tag}} {{.Digest}} {{.ID}}' "$repository") || return 1
  # Validate the whole inventory before deleting anything, and stay within the
  # deployed app's exact repository. Never use global prune or forced removal.
  while read -r listed_repository tag digest image_id extra; do
    [[ -n $listed_repository ]] || continue
    [[ $listed_repository == "$repository" && -z $extra && $image_id =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
    [[ ! -v protected[$image_id] ]] || continue
    if [[ $tag != '<none>' && $tag =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]]; then
      reference=$repository:$tag
    elif [[ $tag == '<none>' && $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
      reference=$repository@$digest
    else
      return 1
    fi
    obsolete[$reference]=1
  done <<< "$inventory"
  for reference in "${!obsolete[@]}"; do
    docker image rm "$reference" >/dev/null || return 1
    removed=$((removed + 1))
  done
  echo "$service image cleanup: removed $removed older image references"
}

transaction=$(mktemp -d "$root/state/deploy.XXXXXXXX")
cp -- "$root/image-refs.env" "$transaction/previous.env"
rollout_pending=0
compose() {
  docker compose -p lpst -f "$root/compose.yaml" --project-directory "$root" --env-file "$1" "${@:2}"
}
finish() {
  result=$?
  trap - EXIT INT TERM HUP
  if (( rollout_pending )); then
    # Restore saved state even if Docker or recovery health subsequently fails.
    set +e
    cp -- "$transaction/previous.env" "$transaction/restore.env" && ref_metadata "$transaction/restore.env" && mv -f -- "$transaction/restore.env" "$root/image-refs.env"
    restored=$?
    if (( restored != 0 )) || ! compose "$root/image-refs.env" up -d --no-deps --no-build --pull never "$service" || ! bash "$root/scripts/check-service.sh" "$service"; then
      echo "$service rollback failed; operator attention required" >&2
    else
      echo "$service previous image restored" >&2
    fi
    (( result != 0 )) || result=1
  fi
  rm -rf -- "$transaction"
  exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

refs[$image_key]=$candidate
for key in BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE; do
  [[ -v refs[$key] ]] || continue
  printf '%s=%s\n' "$key" "${refs[$key]}"
done > "$transaction/candidate.env"
compose "$transaction/candidate.env" config --quiet
# Pull before committing state. A registry failure must leave the running image intact.
compose "$transaction/candidate.env" pull "$service"
# A fresh completed/uploaded backup is mandatory immediately before a backend
# image can run migrations. Share FD 9 instead of opening a nested lock.
if [[ $service == backend ]]; then bash "$root/scripts/backup-db.sh" --lock-held; fi
rollout_pending=1
ref_metadata "$transaction/candidate.env"
mv -f -- "$transaction/candidate.env" "$root/image-refs.env"
compose "$root/image-refs.env" up -d --no-deps --no-build --pull never "$service"
bash "$root/scripts/check-service.sh" "$service"
rollout_pending=0
echo "$service deployed and healthy on loopback"
# Cleanup remains under the shared deployment lock, but a cleanup error must
# not roll back a candidate that has already passed its health checks.
cleanup_images || fail "$service image cleanup failed; healthy deployment retained, inspect Docker before the next rollout"
