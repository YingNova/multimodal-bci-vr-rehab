from build import *
import hashlib
deliver=ROOT/'installer'
deliver.mkdir(exist_ok=True)
name='Kangyou-Standalone-1.0.0-x64.exe'
exe=deliver/name
(ROOT/'tmp').mkdir(exist_ok=True)
csc=Path(os.environ['SystemRoot'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
def compile_setup(payload,output):
    text=(ROOT/'Setup.cs').read_text('utf8').replace('__DIGEST__',payload)
    src=ROOT/'tmp/compiled.cs'
    src.write_text(text,encoding='utf-8-sig')
    subprocess.run([str(csc),'/nologo','/target:winexe','/platform:x64','/optimize+','/out:'+str(output),
        '/win32icon:'+str(APP/'icon.ico'),'/win32manifest:'+str(ROOT/'Setup.manifest'),
        '/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:System.Windows.Forms.dll',
        '/r:System.Drawing.dll','/r:Microsoft.CSharp.dll',str(src)],check=True)
def sha(f):
    with f.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
if __name__=='__main__':
    compile_setup('0'*64,DIST/'Uninstall.exe')
    files=sorted([p for p in DIST.rglob('*') if p.is_file()])
    for p in files:
        assert not p.is_symlink()
        assert p.suffix.lower() not in ('.db','.sqlite','.sqlite3','.log','.env','.bdf','.edf','.dmp','.pyc','.csv','.xls','.xlsx','.pdb','.lnk','.pem','.key')
        assert p.name.lower() not in ('config.json','local_config.json','platform.json','login data','preferences')
    assert not any(str(Path.home()) in f.read_text('utf-8') for f in [APP/'main.js',APP/'app/index.html',PY/'service.py'])
    marker=''.join(sha(p)+'  '+p.relative_to(DIST).as_posix()+'\n' for p in files).encode('utf8')
    (ROOT/'tmp/files.sha256').write_bytes(marker)
    stub=ROOT/'tmp/setup-base.exe'
    compile_setup(hashlib.sha256(marker).hexdigest(),stub)
    print('Checked',len(files),'files',flush=True)
    if 'test' in sys.argv:sys.exit()
    copy(stub,exe)
    with zipfile.ZipFile(exe,'a',compression=zipfile.ZIP_DEFLATED,compresslevel=4) as z:
        z.writestr('Kangyou.files',marker)
        for p in files:z.write(p,p.relative_to(DIST).as_posix())
    print('Size',exe.stat().st_size,flush=True)
    digest=sha(exe)
    (deliver/'SHA256SUMS.txt').write_text(digest+'  '+name+'\n',encoding='ascii')
    print(digest,flush=True)
