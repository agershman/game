'use strict';

// Sensor readings stay on the phone. The game only sees a screen-relative stick.
class TiltSteering {
  constructor(device, onChange, onMove) {
    this.device=device;
    this.onChange=onChange;
    this.onMove=onMove;
    this.active=false;
    this.pending=false;
    this.attempt=0;
    this.read=this.read.bind(this);
  }

  async enable() {
    if(this.active || this.pending)return;
    const device=this.device, sensor=device.DeviceOrientationEvent;
    if(!device.isSecureContext)return this.onChange('Tilt needs HTTPS. Touch is ready.');
    if(!sensor)return this.onChange('Tilt is unavailable here. Touch is ready.');
    const attempt=++this.attempt;
    this.pending=true;
    this.onChange();
    try {
      if(typeof sensor.requestPermission==='function' && await sensor.requestPermission()!=='granted')
        throw Error('Motion access denied');
    } catch {
      if(attempt===this.attempt)this.disable('Allow motion access to use tilt. Touch is ready.');
      return;
    }
    if(attempt!==this.attempt)return;
    this.timeout=device.setTimeout(()=>this.disable('No motion detected. Touch is ready.'),3000);
    device.addEventListener('deviceorientation',this.read);
  }

  disable(message) {
    ++this.attempt;
    this.device.clearTimeout(this.timeout);
    this.device.removeEventListener('deviceorientation',this.read);
    this.pending=this.active=false;
    this.recenter();
    this.onChange(message);
  }

  recenter() {
    this.center=null;
    this.onMove(0,0);
  }

  read({beta,gamma}) {
    const device=this.device;
    if(device.document.hidden || !Number.isFinite(beta) || !Number.isFinite(gamma))return;
    if(this.pending){
      device.clearTimeout(this.timeout);
      this.pending=false;
      this.active=true;
      this.onChange();
    }
    const screen=device.screen.orientation;
    const angle=screen && Number.isFinite(screen.angle) ? screen.angle : device.orientation || 0;
    if(!this.center || angle!==this.center.angle)this.center={beta,gamma,angle};
    const x=gamma-this.center.gamma, y=beta-this.center.beta;
    // Allow four degrees of resting movement. Reach full speed at 23 degrees.
    const axis=v=>Math.sign(v)*Math.max(0,Math.abs(v)-4)/19;
    const a=angle*Math.PI/180;
    this.onMove(axis(x*Math.cos(a)+y*Math.sin(a)),axis(y*Math.cos(a)-x*Math.sin(a)));
  }
}
if(typeof module!=='undefined')module.exports=TiltSteering;
