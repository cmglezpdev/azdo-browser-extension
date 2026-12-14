export interface TreeNode {
  path: string
  /** A folder whose only child is a folder is joined with it, as in `src/app`. */
  name: string
  /** Null for a file. */
  children: TreeNode[] | null
}

export interface TreeRow {
  node: TreeNode
  depth: number
}

const { compare } = new Intl.Collator(undefined, { sensitivity: 'base' })

export function buildTree(paths: readonly string[]): TreeNode[] {
  const roots: TreeNode[] = []
  const folders = new Map<string, TreeNode[]>([['', roots]])
  const childrenOf = (folder: string): TreeNode[] => {
    const known = folders.get(folder)
    if (known) return known
    const children: TreeNode[] = []
    folders.set(folder, children)
    const cut = folder.lastIndexOf('/')
    childrenOf(folder.slice(0, cut)).push({ path: folder, name: folder.slice(cut + 1), children })
    return children
  }
  for (const path of paths) {
    const cut = path.lastIndexOf('/')
    childrenOf(path.slice(0, cut)).push({ path, name: path.slice(cut + 1), children: null })
  }
  return finish(roots)
}

function finish(nodes: TreeNode[]): TreeNode[] {
  for (const node of nodes) {
    while (node.children?.length === 1 && node.children[0]!.children) {
      const only = node.children[0]!
      node.name += `/${only.name}`
      node.path = only.path
      node.children = only.children
    }
    if (node.children) finish(node.children)
  }
  return nodes.sort((a, b) => Number(!a.children) - Number(!b.children) || compare(a.name, b.name))
}

export function visibleRows(nodes: TreeNode[], expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = []
  const visit = (level: TreeNode[], depth: number) => {
    for (const node of level) {
      rows.push({ node, depth })
      if (node.children && expanded.has(node.path)) visit(node.children, depth + 1)
    }
  }
  visit(nodes, 0)
  return rows
}

/** Every folder above `path`, outermost first. */
export function foldersAbove(path: string): string[] {
  const folders: string[] = []
  for (let cut = path.indexOf('/', 1); cut !== -1; cut = path.indexOf('/', cut + 1)) folders.push(path.slice(0, cut))
  return folders
}
