// mts.mjs - for `node --import`: the scripts name each other `.mjs`, as this repo's do for tsx. The image has only Node, so here
// such a name finds the `.mts` file.
import { registerHooks } from 'node:module'

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('./') && name.endsWith('.mjs') ? `${name.slice(0, -3)}mts` : name, context)
})
