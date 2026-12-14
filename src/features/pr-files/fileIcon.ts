/** The same icons that the native tree shows, from the font the page already has. */
const EXTENSIONS: Record<string, string> = {
  FileASPX: 'aspx',
  Script: 'bat cmd',
  CPlusPlusLanguage: 'c cc h hpp cpp cxx',
  CoffeeScript: 'coffee litcoffee',
  CSharpLanguage: 'cs',
  FileCSS: 'css',
  WordDocument: 'doc docx',
  FSharpLanguage: 'fs fsx',
  FileHTML: 'htm html',
  FileJAVA: 'java',
  JavaScriptLanguage: 'js',
  FileLess: 'less',
  MarkDownLanguage: 'md markdown mdown',
  FilePDB: 'pdb',
  PowerPointDocument: 'ppt pptx',
  PowerShell: 'ps1 psm1',
  PythonLanguage: 'py',
  FileSass: 'sass',
  FileTypeSolution: 'sln',
  FileSQL: 'sql',
  TypeScriptLanguage: 'ts cts mts tsx',
  Embed: 'xml',
  FileYML: 'yml yaml',
}

const ICONS = new Map(Object.entries(EXTENSIONS).flatMap(([icon, list]) => list.split(' ').map((extension) => [extension, icon])))

export const fileIcon = (path: string) => ICONS.get(path.slice(path.lastIndexOf('.') + 1).toLowerCase()) ?? 'Page'
