import { fileExtensions, fileNames, folderNames, light } from 'material-icon-theme/dist/material-icons.json'

export type FileKind = 'file' | 'folder' | 'open-folder'

export function fileIcon(path: string, kind: FileKind): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const names = [path.split('/').slice(-2).join('/'), name]
  if (kind === 'file') return lookUp(fileNames, names) ?? lookUp(fileExtensions, extensionsLongestFirst(name)) ?? 'file'
  const folder = lookUp(folderNames, names) ?? 'folder'
  return kind === 'folder' ? folder : `${folder}-open`
}

const LIGHT_ICONS = new Set(Object.values(light).flatMap((table) => Object.values(table)))

/** The version of `icon` for light backgrounds, or `icon` itself when it looks right on both. */
export const lightIcon = (icon: string) => (LIGHT_ICONS.has(`${icon}_light`) ? `${icon}_light` : icon)

const extensionsLongestFirst = (name: string) =>
  name
    .split('.')
    .map((_, index, parts) => parts.slice(index).join('.'))
    .slice(1)

function lookUp(table: Record<string, string>, keys: string[]): string | undefined {
  const key = keys.flatMap((key) => [key, key.toLowerCase()]).find((key) => Object.hasOwn(table, key))
  return key === undefined ? undefined : table[key]
}
