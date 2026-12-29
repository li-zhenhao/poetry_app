"""把 .app 打成 zip：保留符号链接和执行权限，文件名标明 UTF-8（中文名在 Mac 上才不会乱码）。
用法：python3 scripts/zip-mac.py release/诗囊-darwin-arm64/诗囊.app 输出.zip"""
import os, stat, sys, zipfile
src, out = sys.argv[1].rstrip('/'), sys.argv[2]
base = os.path.dirname(src)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for root, dirs, files in os.walk(src):
        for name in sorted(files + [d for d in dirs if os.path.islink(os.path.join(root, d))]):
            p = os.path.join(root, name); rel = os.path.relpath(p, base); st = os.lstat(p)
            info = zipfile.ZipInfo(rel, (2026, 12, 27, 12, 0, 0)); info.create_system = 3; info.external_attr = st.st_mode << 16; info.compress_type = zipfile.ZIP_DEFLATED
            info.flag_bits |= 0x800
            data = os.readlink(p).encode() if stat.S_ISLNK(st.st_mode) else open(p, 'rb').read()
            z.writestr(info, data)
        if not files and not dirs:  # 空的语言文件夹也要留着，系统靠它判断界面语言
            info = zipfile.ZipInfo(os.path.relpath(root, base) + '/', (2026, 12, 27, 12, 0, 0)); info.create_system = 3; info.external_attr = (os.lstat(root).st_mode << 16) | 0x10; info.flag_bits |= 0x800; z.writestr(info, b'')
        dirs[:] = [d for d in dirs if not os.path.islink(os.path.join(root, d))]
