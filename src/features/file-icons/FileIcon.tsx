import type { CSSProperties } from 'react'
import { browser } from 'wxt/browser'
import { fileIcon, lightIcon, type FileKind } from '@/domain/fileIcon'
import { Icon } from '@/features/pr-files/Icon'

/** CSS draws the icon on the element that has this attribute and the properties of `iconImages`. */
export const ICON = 'data-azx-icon'

const image = (icon: string) => `url("${browser.runtime.getURL(`/file-icons/${icon}.svg`)}")`

export const iconImages = (icon: string) => ({ '--azx-icon': image(icon), '--azx-icon-light': image(lightIcon(icon)) })

export function FileIcon({ path, kind, material }: { path: string; kind: FileKind; material: boolean }) {
  if (!material) {
    return kind === 'file' ? <Icon name="Page" className="medium" /> : <Icon name="FabricFolderFill" className="medium repos-folder-icon" />
  }
  const icon = fileIcon(path, kind)
  return <span aria-hidden="true" {...{ [ICON]: icon }} style={iconImages(icon) as CSSProperties} />
}
