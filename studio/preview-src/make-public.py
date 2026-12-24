from pathlib import Path
import hashlib,subprocess,zipfile,sys
base=Path(__file__).resolve().parent
src=base/'open'
out=base/'preview'
art=base/'public-assets'
checks=base/'checks'
for f in [out,art,checks]:f.mkdir(exist_ok=True)
files=['SkyClock','Forearm','Fingers','Flight','Fusion']
app='Kangyou-Preview'
csc=Path('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe')
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def compilecs(files,dest,extra=[]):
    args=[str(csc),'/nologo','/target:winexe','/codepage:65001','/platform:x64','/optimize+','/out:'+str(dest),'/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/r:System.Core.dll',*extra,*[str(x) for x in files]]
    subprocess.run(args,check=True)
def build():
    shared=[src/'Canvas.cs',src/'Session.cs']
    for i,name in enumerate(files):
        temp=base/(name+'.cs')
        temp.write_text((src/'Game.cs').read_text('utf8').replace('GAME_ID',str(i)),encoding='utf8')
        compilecs(shared+[temp],out/(name+'.exe'))
    launcher=base/'PreviewApp.cs'
    hashes=','.join('"'+sha(out/(f+'.exe'))+'"' for f in files)
    launcher.write_text((src/'App.cs').read_text('utf8').replace('GAME_HASHES',hashes),encoding='utf8')
    compilecs(shared+[launcher],out/(app+'.exe'))
def test(folder):
    for name in [*files,app]:
        exe=folder/(name+'.exe')
        res=subprocess.run([str(exe),'--check',str(checks)],timeout=35,creationflags=subprocess.CREATE_NO_WINDOW)
        assert not res.returncode,(name,res.returncode)
        print('PASS',name,flush=True)
if __name__=='__main__':
    if 'compile' in sys.argv:build()
    if 'test' in sys.argv:test(out)
    if 'pack' in sys.argv:
        zipname=art/'Kangyou-Preview-APP-2.14.2-x64.zip'
        setup=art/'Kangyou-Preview-Setup-1.2.0-x64.exe'
        with zipfile.ZipFile(zipname,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
            for name in [app,*files]:
                p=out/(name+'.exe');z.write(p,p.name)
            z.write(src/'README.txt','使用说明.txt')
        with zipfile.ZipFile(zipname) as z:
            assert z.testzip() is None and len(z.namelist())==7
        temp=base/'PreviewInstall.cs'
        temp.write_text((src/'Setup.cs').read_text('utf8').replace('APP_HASH',sha(zipname)),encoding='utf8')
        compilecs([temp],setup,['/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/resource:'+str(zipname)+',bundle'])
        for name in files:
            (art/(name+'.exe')).write_bytes((out/(name+'.exe')).read_bytes())
        manifest=''.join(sha(p)+'  '+p.name+'\n' for p in [setup,zipname]+[art/(n+'.exe') for n in files])
        (art/'SHA256SUMS.txt').write_text(manifest,encoding='ascii')
        print(manifest)
    if 'installed' in sys.argv:
        subprocess.run([str(art/'Kangyou-Preview-Setup-1.2.0-x64.exe'),'--check'],timeout=20,creationflags=subprocess.CREATE_NO_WINDOW,check=True)
        test(art/'install-test'/'KangyouPreview-1.2.0')
