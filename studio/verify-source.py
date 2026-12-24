"""Compare the two published archives against tracked source files."""
import json, sys, hashlib, zipfile
from pathlib import Path
root=Path(__file__).resolve().parent
folder=Path(sys.argv[1])
manifest=json.loads((root/'files.json').read_text('utf8'))
archives={'APP':('Kangyou-APP-2.14.2-x64.zip','Kangyou-APP-2.14.2/'),'Standalone':('Kangyou-Standalone-1.2.0-x64.exe','')}
for edition,(archive,prefix) in archives.items():
    with zipfile.ZipFile(folder/archive) as z:
        for rel,(local,expected) in manifest[edition].items():
            src=(root/local).read_bytes()
            if hashlib.sha256(src).hexdigest()!=expected or z.read(prefix+rel)!=src:
                raise ValueError(f'{edition} file mismatch {rel}')
    print(edition,len(manifest[edition]),'source files verified')
