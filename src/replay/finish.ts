import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

// One depth texture drives contact shading and focal falloff. The pass is
// stateless so pausing, jumping between stages and rewinding remain identical.
const fragment = /* glsl */`
varying vec2 vUv;
uniform sampler2D image;
uniform sampler2D depth;
uniform vec2 pixel;
uniform vec2 clips;
uniform float focal;
uniform float focus;
uniform float wide;

float distanceAt(vec2 uv) {
  float z = texture2D(depth, uv).x;
  return clips.x*clips.y / (clips.y-z*(clips.y-clips.x));
}
vec3 positionAt(vec2 uv) {
  float d = distanceAt(uv);
  return vec3((uv-.5)/pixel*d/focal,-d);
}
vec3 least(vec3 a, vec3 b) {
  return abs(a.z)<abs(b.z) ? a : b;
}
float noise(vec2 p) {
  return fract(52.982 * fract(.06711*p.x + .0058388*p.y));
}
const mat2 rotate = mat2(-.73737, .67549, -.67549, -.73737);

void main() {
  vec2 uv = vUv;
  vec3 p = positionAt(uv);
  float d = -p.z;
  float seed = noise(gl_FragCoord.xy);
  vec2 spin = vec2(cos(seed*6.28319),sin(seed*6.28319));
  vec3 dx = least(positionAt(uv+vec2(pixel.x,0.))-p,p-positionAt(uv-vec2(pixel.x,0.)));
  vec3 dy = least(positionAt(uv+vec2(0.,pixel.y))-p,p-positionAt(uv-vec2(0.,pixel.y)));
  vec3 normal = normalize(cross(dx,dy));
  float radius = clamp(.56*focal/d,7.,76.);
  float occlusion = 0.;
  // Spiral of neighbour positions in metric view space.
  for (int i=0; i<18; i++) {
    float t = (float(i)+.5)/18.;
    vec2 q = uv + pixel * spin * (1.3 + radius*t*t);
    vec3 v = positionAt(q) - p;
    float len = length(v) + .00001;
    occlusion += max(0.,dot(normal,v)/len-.073) * (1.-smoothstep(.05,.81,len));
    spin = rotate * spin;
  }
  float ao = clamp(1.-occlusion*.106,.37,1.);
  float coc = (1.-wide)*smoothstep(.105,.63,abs(1.-focus/d));
  float r = coc * min(6.,.007/pixel.y);
  vec3 color = texture2D(image,uv).rgb;
  if(r > .34) {
    float total = 1.;
    for(int i=0;i<16;i++) {
      vec2 q = uv + pixel*spin*r*sqrt((float(i)+.5)/16.);
      float delta = distanceAt(q)-d;
      float w = smoothstep(-2.,-.05,delta);
      color += texture2D(image,q).rgb*w;
      total += w;
      spin = rotate*spin;
    }
    color /= total;
  }
  color *= mix(vec3(.85,.92,1.),vec3(1.),ao)*mix(ao,1.,coc*.68);
  float vignette = dot(uv-.5,uv-.5);
  color *= 1.055 - .36*vignette;
  gl_FragColor = vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function lens(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const depthTexture = new T.DepthTexture(1,1,T.UnsignedIntType);
  const target = new T.WebGLRenderTarget(1,1,{
    samples: 4, type: hdr ? T.HalfFloatType : T.UnsignedByteType, depthTexture,
  });
  const shader = new T.ShaderMaterial({
    uniforms: {
      image: {value:target.texture}, depth:{value:depthTexture},
      pixel:{value:new T.Vector2()}, focal:{value:1}, focus:{value:1}, wide:{value:0},
      clips:{value:new T.Vector2(camera.near,camera.far)},
    },
    depthTest:false, depthWrite:false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: fragment,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2,2),shader);
  const flat = new T.OrthographicCamera(-1,1,1,-1,0,2);
  quad.frustumCulled = false;
  return {
    size(width:number,height:number) {
      target.setSize(width,height);
      shader.uniforms.pixel.value.set(1/width,1/height);
    },
    render(scene:T.Scene,focus:number,wide:boolean) {
      shader.uniforms.clips.value.set(camera.near,camera.far);
      shader.uniforms.focus.value = focus;
      shader.uniforms.wide.value = Number(wide);
      shader.uniforms.focal.value = target.height/(2*Math.tan(camera.fov*Math.PI/360));
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(quad,flat);
    },
    dispose() {
      target.dispose();
      shader.dispose();
      quad.geometry.dispose();
    },
  };
}

// A blurred reflection under the paint and wheels, limited to the resin slab.
export function epoxyFloor(scene:T.Scene) {
  const reflector = new Reflector(new T.PlaneGeometry(65,48), {
    textureWidth:384, textureHeight:216, multisample:0, clipBias: .0001,
    shader: {
      uniforms: { tDiffuse:{value:null}, color:{value:null}, textureMatrix:{value:null} },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 mirror;
        varying vec2 local;
        void main(){
          mirror=textureMatrix*vec4(position,1.);
          local=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec4 mirror;
        varying vec2 local;
        void main(){
          vec2 uv=mirror.xy/mirror.w;
          float speckle=fract(52.983*fract(dot(floor(local*174.),vec2(.06711,.005837))));
          vec3 glass=texture2D(tDiffuse,uv,2.4).rgb;
          gl_FragColor=vec4(min(glass,vec3(1.15)),.155+.058*speckle);
        }`,
    },
  });
  const target = reflector.getRenderTarget();
  target.texture.generateMipmaps = true;
  target.texture.minFilter = T.LinearMipmapLinearFilter;
  const material = reflector.material as T.ShaderMaterial;
  material.depthWrite = false;
  material.transparent = true;
  reflector.renderOrder = -1;
  reflector.rotation.x = -Math.PI*.5;
  reflector.position.y = -.001;
  scene.add(reflector);
  return reflector;
}
