// csg.ts —— STL 布尔减法：C = B - A
// 依赖：three, three-stdlib, three-csg-ts

import {
  Mesh,
  MeshStandardMaterial,
  BufferGeometry,
  Matrix4,
  Euler,
} from 'three';

import { STLLoader, STLExporter } from 'three-stdlib';
import { CSG } from 'three-csg-ts';

// ------------ 输入类型：偏移 + 旋转（度） ------------
export interface TransformInput {
  offset: { x: number; y: number; z: number };
  rotationDeg: { x: number; y: number; z: number };
}

// 角度 -> 弧度
function degToRad(deg: { x: number; y: number; z: number }): Euler {
  return new Euler(
    (deg.x * Math.PI) / 180,
    (deg.y * Math.PI) / 180,
    (deg.z * Math.PI) / 180
  );
}

const loader = new STLLoader();
const exporter = new STLExporter();

// ------------ 加载 STL ------------
function loadSTL(url: string): Promise<BufferGeometry> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (geo: BufferGeometry) => {
        geo.computeVertexNormals();
        resolve(geo);
      },
      undefined,
      reject
    );
  });
}

// ------------ 创建带变换的 Mesh ------------
function createTransformedMesh(geom: BufferGeometry, t: TransformInput): Mesh {
  const mesh = new Mesh(geom, new MeshStandardMaterial());

  mesh.position.set(t.offset.x, t.offset.y, t.offset.z);
  mesh.rotation.copy(degToRad(t.rotationDeg));

  // three-csg-ts 使用 mesh.matrix
  mesh.updateMatrix(); // 用本地变换填充 matrix
  mesh.updateMatrixWorld(true);

  return mesh;
}

// ------------ ⭐ 主函数：执行 B - A 并导出 STL ------------
export async function subtractSTL(
  stlA: string,
  stlB: string,
  transA: TransformInput,
  transB: TransformInput
): Promise<Blob> {
  console.log('1. 加载 STL...');
  const [geoA, geoB] = await Promise.all([loadSTL(stlA), loadSTL(stlB)]);

  console.log('2. 应用变换...');
  const meshA = createTransformedMesh(geoA, transA); // A
  const meshB = createTransformedMesh(geoB, transB); // B

  console.log('3. 执行 CSG：C = B - A ...');

  // three-csg-ts：从 Mesh 构建 CSG 对象
  const csgA = CSG.fromMesh(meshA);
  const csgB = CSG.fromMesh(meshB);

  // B - A
  const csgResult = csgB.subtract(csgA);

  // 生成结果 Mesh，使用 B 的矩阵和材质
  const resultMesh = CSG.toMesh(csgResult, meshB.matrix, meshB.material);
  resultMesh.geometry.computeVertexNormals();

  // （可选）如果你希望导出的 STL 是 B 的本地坐标，可再乘一个逆矩阵：
  const invB = new Matrix4().copy(meshB.matrix).invert();
  resultMesh.geometry.applyMatrix4(invB);
  resultMesh.geometry.computeVertexNormals();

  console.log('4. 导出二进制 STL...');
  const buffer = exporter.parse(resultMesh, { binary: true }) as ArrayBuffer;

  return new Blob([buffer], { type: 'application/sla' });
}
