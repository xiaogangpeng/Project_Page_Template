import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.161/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.161/examples/jsm/controls/OrbitControls.js";

export class SMPLViewer {
    constructor(canvas, loadingElement) {
        this.canvas = canvas;
        this.loadingElement = loadingElement;

        // --- 1. Scene Setup ---
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xF7F7F7);
        this.scene.fog = new THREE.Fog(0xF7F7F7, 10, 50);

        // --- 2. Camera Setup ---
        this.camera = new THREE.PerspectiveCamera(45, canvas.clientWidth / canvas.clientHeight, 0.01, 1000);
        this.camera.position.set(0, 2, 5);

        // --- 3. Renderer Init ---
        this.renderer = new THREE.WebGLRenderer({ 
            canvas: canvas, 
            antialias: true, 
            alpha: true 
        });
        
        // Canvas Size & Pixel Ratio
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        this.renderer.setSize(width, height, false);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // 兼顾性能与高清

        // Renderer Settings
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;

        // --- 4. Lighting  ---
        const ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
        this.scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
        dirLight.position.set(5, 10, 7);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.bias = -0.0005;
        this.scene.add(dirLight);

        const fillLight = new THREE.DirectionalLight(0xeef4ff, 0.5);
        fillLight.position.set(-5, 0, 5);
        this.scene.add(fillLight);

        const backLight = new THREE.DirectionalLight(0xffffff, 0.5);
        backLight.position.set(0, 5, -10);
        this.scene.add(backLight);

        // --- 5. Ground ---
        const groundGeo = new THREE.PlaneGeometry(100, 100);
        const groundMat = new THREE.ShadowMaterial({ opacity: 0.25, color: 0x000000 });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);

        // --- 6. Grid ---
        const grid = new THREE.GridHelper(20, 20, 0xdddddd, 0xeeeeee);
        this.scene.add(grid);

        // --- 7. Controls ---
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.target.set(0, 1, 0);
        this.controls.update();

        // --- 8. Character Mesh Container ---
        this.characters = []; 
        
        this.globalFrame = 0;
        this.fps = 30;

        // Animation Loop Start
        requestAnimationFrame((t) => this.animate(t));
    }

    /**
     * add a new mesh
     * @param {Object} meshData - Float32Array Vertex animation data
     * @param {Object} faceData -  Uint32Array Face index
     * @param {Number|String} color - Color hex value (e.g, 0xff0000 or "#ff0000")
     */

    addCharacter(meshData, faceData, color = '55aaff') {
        const numFrames = meshData.shape[0];
        const numVerts = meshData.shape[1];

        // 1. Prepare Geometry
        const geom = new THREE.BufferGeometry();

        const positions = new Float32Array(numVerts * 3);
        const initialOffset = 0; 
        for (let i = 0; i < numVerts * 3; i++) {
            positions[i] = meshData.data[initialOffset + i];
        }

        const posAttr = new THREE.BufferAttribute(positions, 3);
        posAttr.setUsage(THREE.DynamicDrawUsage); // 标记为动态更新
        geom.setAttribute("position", posAttr);

        // 2.(Faces)

        const numFaces = faceData.shape[0];
        const indices = new Uint32Array(numFaces * 3);
        for (let i = 0; i < numFaces; i++) {
            indices[i * 3 + 0] = Number(faceData.data[i * 3 + 0]);
            indices[i * 3 + 1] = Number(faceData.data[i * 3 + 1]);
            indices[i * 3 + 2] = Number(faceData.data[i * 3 + 2]);
        }
        geom.setIndex(new THREE.BufferAttribute(indices, 1));
        geom.computeVertexNormals();

        // 3. Create Material
        const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(color), // 支持 hex 或 string
            roughness: 0.8,
            metalness: 0.1,
            side: THREE.DoubleSide
        });

        // 4. Create Mesh
        const mesh = new THREE.Mesh(geom, mat);
        mesh.castShadow = true;      // Active shadow casting
        mesh.receiveShadow = true;   // Active shadow receiving


        this.scene.add(mesh);

        // 5. Update characters list
        this.characters.push({
            mesh: mesh,
            geometry: geom,
            meshData: meshData,
            numVerts: numVerts,
            numFrames: numFrames
        });

        // Hide loading icon
        if (this.loadingElement) {
            this.loadingElement.style.display = "none";
        }
    }

    // clear all characters
    clearCharacters() {
        this.characters.forEach(char => {
            this.scene.remove(char.mesh);
            char.geometry.dispose();
            char.mesh.material.dispose();
        });
        this.characters = [];
    }

    resizeRendererToDisplaySize() {
        const canvas = this.canvas;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (canvas.width !== width || canvas.height !== height) {
            this.renderer.setSize(width, height, false);
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
        }
    }

    animate() {
        requestAnimationFrame((t) => this.animate(t));
        
        this.controls.update();
        this.resizeRendererToDisplaySize();

        // update global frame
        this.globalFrame += this.fps / 60;


        this.characters.forEach(char => {
            if (!char.meshData) return;


            const frameIdx = Math.floor(this.globalFrame) % char.numFrames;
            

            const posAttr = char.geometry.getAttribute("position");
            const rawData = char.meshData.data;
            const Nv = char.numVerts;

            const dataOffset = frameIdx * Nv * 3;

            // Update vertex positions
            for (let i = 0; i < Nv * 3; i++) {
                posAttr.array[i] = rawData[dataOffset + i];
            }


            posAttr.needsUpdate = true;
            
            char.geometry.computeVertexNormals();
        });

        this.renderer.render(this.scene, this.camera);
    }
}