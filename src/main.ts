// 导入 CSS
import './style.css';

// 导入 CSG 模块
import { subtractSTL, TransformInput } from './csg.ts';

// 导入 Three.js 核心组件
import * as THREE from 'three';
// 导入 STLLoader (用于加载) 和 OrbitControls (用于鼠标控制)
import { STLLoader, OrbitControls } from 'three-stdlib';

// --- 1. 配置切割任务 ---
const MODEL_A_PATH = '/modelA.stl'; // “切割工具” (小方块)
const MODEL_B_PATH = '/modelB.stl'; // “被切割物体” (大方块)

// A (小方块) 的变换：向右移动15个单位
const transformA: TransformInput = {
  offset: { x: 15, y: 0, z: 0 },
  rotationDeg: { x: 0, y: 0, z: 0 },
};

// B (大方块) 的变换：保持在原地
const transformB: TransformInput = {
  offset: { x: 0, y: 0, z: 0 },
  rotationDeg: { x: 0, y: 0, z: 0 },
};

// --- 2. 3D 查看器全局变量 ---
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let renderer: THREE.WebGLRenderer;
let controls: OrbitControls;
const loader = new STLLoader(); // STLLoader 全局实例化

let meshA: THREE.Mesh; // A 模型的引用
let meshB: THREE.Mesh; // B 模型的引用

/**
 * 辅助函数：初始化 3D 查看器
 */
function initViewer() {
  const container = document.getElementById('viewer-container');
  if (!container) {
    console.error('错误：找不到 #viewer-container 元素。');
    return;
  }

  // 1. 场景
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x333333); // 改为深灰色背景，模型更突出

  // 2. 相机
  const fov = 60; // 视角
  const aspect = container.clientWidth / container.clientHeight;
  const near = 0.1;
  const far = 1000;
  camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
  camera.position.set(30, 40, 60); // 调整相机位置
  camera.lookAt(0, 0, 0); // 确保相机看向原点

  // 3. 渲染器
  renderer = new THREE.WebGLRenderer({ antialias: true }); // 开启抗锯齿
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement); // 把渲染器(画布)添加到div中

  // 4. 灯光
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7); // 环境光
  scene.add(ambientLight);
  const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0); // 平行光
  directionalLight.position.set(1, 1, 1);
  scene.add(directionalLight);

  // 5. 鼠标控制器
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; // 增加惯性，使旋转更平滑
  controls.dampingFactor = 0.05;

  // 6. 辅助网格 (灰色)
  const gridHelper = new THREE.GridHelper(100, 20, 0x555555, 0x555555);
  scene.add(gridHelper);

  // 7. 【新功能】添加三维坐标系 (AxesHelper)
  // 参数 50 代表坐标轴的长度
  // 红色 = X 轴 | 绿色 = Y 轴 | 蓝色 = Z 轴
  const axesHelper = new THREE.AxesHelper(50);
  scene.add(axesHelper);

  // 8. 渲染循环 (核心：让3D动起来)
  function animate() {
    requestAnimationFrame(animate); // 告诉浏览器下一帧继续调用我
    controls.update(); // 更新控制器（处理惯性）
    renderer.render(scene, camera); // 渲染器重新“画”一帧
  }
  animate(); // 启动循环！

  // 9. 响应窗口大小变化
  window.addEventListener('resize', () => {
    if (container) {
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    }
  });
}

/**
 * 辅助函数：加载并显示一个STL模型
 */
async function loadAndShowModel(
  url: string,
  transform: TransformInput,
  color: THREE.ColorRepresentation,
  opacity: number = 1.0
): Promise<THREE.Mesh> {
  // 异步加载STL文件
  const geometry = await loader.loadAsync(url);

  // 创建材质
  const material = new THREE.MeshStandardMaterial({
    color: color,
    transparent: opacity < 1.0,
    opacity: opacity,
    metalness: 0.1, // 给一点金属感
    roughness: 0.5, // 一点粗糙度
  });

  // 创建网格 (模型)
  const mesh = new THREE.Mesh(geometry, material);

  // 应用变换
  mesh.position.set(transform.offset.x, transform.offset.y, transform.offset.z);
  const rad = transform.rotationDeg;
  mesh.rotation.set(
    (rad.x * Math.PI) / 180,
    (rad.y * Math.PI) / 180,
    (rad.z * Math.PI) / 180
  );

  // 把模型添加到场景中
  scene.add(mesh);
  return mesh; // 返回这个 mesh，方便后面引用
}

// --- 3. 获取网页元素 ---
const button = document.getElementById('runButton') as HTMLButtonElement;
const statusDiv = document.getElementById('status')!;
const downloadLinkDiv = document.getElementById('download-link')!;

// --- 4. 主程序入口 ---

// 4.1. 初始化3D视图
initViewer();

// 4.2. 立刻加载并显示 A 和 B (切割前的样子)
async function showInitialState() {
  try {
    statusDiv.textContent = '正在加载模型 A 和 B...';
    // A (小方块) 为半透明红色
    meshA = await loadAndShowModel(MODEL_A_PATH, transformA, 0xff0000, 1.0);
    // B (大方块) 为不透明蓝色
    meshB = await loadAndShowModel(MODEL_B_PATH, transformB, 0x007bff, 0.5);
    statusDiv.textContent = 'A 和 B 加载完毕。请点击按钮开始计算。';
  } catch (error) {
    console.error('加载初始模型失败:', error);
    statusDiv.textContent = '加载模型失败，请检查F12控制台错误。';
  }
}
showInitialState();

// 4.3. 绑定按钮点击事件 (执行切割)
button.addEventListener('click', async () => {
  console.log('按钮被点击，开始执行...');
  button.disabled = true;
  button.textContent = '正在计算中...';
  statusDiv.textContent = '1. 正在执行 CSG 减法... (请稍候)';
  downloadLinkDiv.innerHTML = '';

  try {
    // 2. “喊开工”：调用核心函数
    const modelCBlob: Blob = await subtractSTL(
      MODEL_A_PATH,
      MODEL_B_PATH,
      transformA,
      transformB
    );

    // 3. “收货”：处理 Blob
    console.log('计算完成! 成功拿到 Blob:', modelCBlob);
    statusDiv.textContent = '计算完成！正在加载结果模型 C...';

    // --- 关键：显示模型 C ---

    // 3.1 隐藏 B (大方块)
    if (meshB) {
      meshB.visible = false;
    }
    if (meshA) {
      meshA.visible = false;
    }

    // 3.2 创建 Blob URL 并加载 C
    const blobUrl = URL.createObjectURL(modelCBlob);

    // C (结果) 为不透明绿色
    // 注意：C 是在 B 的本地坐标系中，所以我们要用 B 的变换 (transformB) 来显示它
    await loadAndShowModel(blobUrl, transformB, 0x28a745, 1.0); // 绿色

    statusDiv.textContent = '模型 C (绿色) 已加载';

    // 3.3 创建下载链接
    const downloadUrl = URL.createObjectURL(modelCBlob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = 'modelC.stl';
    link.textContent = '下载 ModelC.stl (绿色模型)';
    downloadLinkDiv.appendChild(link);

    button.disabled = false;
    button.textContent = '重新计算';
  } catch (error) {
    console.error('CSG 运算失败:', error);
    statusDiv.textContent = `计算失败: ${error.message || error}`;
    button.disabled = false;
    button.textContent = '重新计算';
    // 如果失败了，把 B 重新显示出来
    if (meshB) meshB.visible = true;
  }
});
