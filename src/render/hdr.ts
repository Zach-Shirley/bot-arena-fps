/** The colour format scenes are drawn in. The compact one needs an extension that some phones lack; those use the common half-float format. */
import * as THREE from 'three';
export const HDR: { type: THREE.TextureDataType; format: THREE.PixelFormat } = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };
export function chooseHdr(gl: THREE.WebGLRenderer): void { if (!gl.getContext().getExtension('EXT_color_buffer_float')) { HDR.type = THREE.HalfFloatType; HDR.format = THREE.RGBAFormat; } }
