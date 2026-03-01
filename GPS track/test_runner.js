const fs = require('fs');
const html = fs.readFileSync('travel-3d.html', 'utf8');

const scriptMatch = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (scriptMatch) {
    let scriptContent = scriptMatch[1];

    // Stub THREE and DOM
    scriptContent = scriptContent.replace(/import \* as THREE from 'three';/, `
        const THREE = {
            Vector3: class {
                constructor(x=0,y=0,z=0) { this.x=x; this.y=y; this.z=z; }
                add(v) { this.x+=v.x; this.y+=v.y; this.z+=v.z; return this; }
                divideScalar(s) { this.x/=s; this.y/=s; this.z/=s; return this; }
            },
            CatmullRomCurve3: class {
                constructor(pts) { this.pts = pts; }
            }
        };
        const document = { getElementById: () => ({ style: {} }), body: { appendChild: () => {} } };
        const window = { innerWidth: 1000, innerHeight: 1000, devicePixelRatio: 1, addEventListener: () => {} };
        const requestAnimationFrame = () => {};
    `);

    // Stop before full THREE scene setup
    scriptContent = scriptContent.split('// --- Scene Setup ---')[0];

    scriptContent += `\nconsole.log("Waypoints:", waypoints.length);
console.log("Smoothed:", smoothedWaypoints.length);
if (smoothedWaypoints.some(p => isNaN(p.x) || isNaN(p.y) || isNaN(p.z))) {
    console.log("NaN found in smoothedWaypoints!");
}
console.log(waypoints[0]);
`;

    fs.writeFileSync('test.js', scriptContent);
} else {
    console.log('No module script found');
}
