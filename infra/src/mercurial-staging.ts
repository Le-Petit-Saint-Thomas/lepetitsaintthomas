/** Root-only ancestors keep verified code and secret stdin safe until execution. */
export const protectedMercurialStage = (
  prefix: string
): string => `work=$(python3 - <<'LPST_PROTECTED_STAGE_ROOT'
import stat,tempfile
from pathlib import Path
base=Path('/var/lib/lpst')
for ancestor in [*reversed(base.parents),base]:
 try: metadata=ancestor.lstat()
 except OSError: raise RuntimeError('unsafe staging ancestor') from None
 if not stat.S_ISDIR(metadata.st_mode) or metadata.st_uid!=0 or metadata.st_mode&0o022:
  raise RuntimeError('unsafe staging ancestor')
print(tempfile.mkdtemp(prefix='${prefix}.',dir=base))
LPST_PROTECTED_STAGE_ROOT
)`;
