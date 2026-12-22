"""Quita de React Native dos complementos que solo están en plugins.gradle.org, un sitio que suele fallar.
Uno formatea código y el otro descarga Java 17, que en GitHub ya viene instalado."""
import pathlib, re
base = pathlib.Path('node_modules/@react-native/gradle-plugin')
def cambiar(archivo, patron, nuevo=''):
    p = base / archivo
    s, n = re.subn(patron, nuevo, p.read_text(), flags=re.S)
    if not n: raise SystemExit(f'No encontré qué cambiar en {p}: ¿cambió React Native?')
    p.write_text(s)
cambiar('settings.gradle.kts', r'plugins \{ id\("org\.gradle\.toolchains\.foojay[^\n]*\n')
cambiar('build.gradle.kts', r'  alias\(libs\.plugins\.ktfmt\)[^\n]*\n')
cambiar('build.gradle.kts', r'tasks\.named\("ktfmtCheck"\).*$')
for m in ('shared', 'shared-testutil', 'settings-plugin', 'react-native-gradle-plugin'):
    cambiar(f'{m}/build.gradle.kts', r'  alias\(libs\.plugins\.ktfmt\)\n')
print('Listo')
