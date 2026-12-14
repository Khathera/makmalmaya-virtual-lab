import type * as THREE from 'three'

/**
 * Lets UI outside the 3D canvas (like the "Record reading" button) know where the camera —
 * the student's eye — currently is.
 */
export const labCamera: { current: THREE.Camera | null } = { current: null }
