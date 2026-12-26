export const NATIVE_METHODS = [
  'back',
  'captureViewportImage',
  'clickHandle',
  'clickPoint',
  'diffSpatialScene',
  'drag',
  'fillForm',
  'findInScene',
  'forward',
  'hoverHandle',
  'listDownloads',
  'observeSpatialScene',
  'pressKey',
  'resolveSceneHandle',
  'scroll',
  'scrollToHandle',
  'selectOption',
  'setDownloadBehavior',
  'setInputFiles',
  'stroke',
  'strokeBatch',
  'typeIntoHandle',
]

const NATIVE_METHOD_SET = new Set(NATIVE_METHODS)
const ENGINE_PREFIX = 'Oasis.'
const DEEPWEB_PREFIX = 'DeepWeb.'

/**
 * Normalize a native method name to the name expected by the engine.
 * Accepts the documented DeepWeb alias, bare method names, and the
 * engine's original prefix for backward compatibility.
 */
export function normalizeNativeMethod(method) {
  if (typeof method !== 'string') return method
  if (method.startsWith(ENGINE_PREFIX)) return method
  if (method.startsWith(DEEPWEB_PREFIX)) {
    const name = method.slice(DEEPWEB_PREFIX.length)
    return NATIVE_METHOD_SET.has(name) ? `${ENGINE_PREFIX}${name}` : method
  }
  return NATIVE_METHOD_SET.has(method) ? `${ENGINE_PREFIX}${method}` : method
}

export function isNativeMethod(method) {
  return typeof method === 'string' && normalizeNativeMethod(method).startsWith(ENGINE_PREFIX)
}
