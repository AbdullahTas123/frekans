// Mono mic only. Run on the audio thread even when the game is in focus.
class VoiceLevel extends AudioWorkletProcessor {
  constructor(){
    super()
    this.last=new Float32Array(128)
    this.envelope=0
    this.silent=0
    this.amp=1
    this.limit=1
    this.peak=0
    this.manual=1
    this.port.onmessage=({data})=>{
      if(data===null) this.closed=true
      else {this.auto=data.auto; this.manual=data.manual}
    }
  }
  process(inputs,outputs){
    if(this.closed) return false
    const x=inputs[0][0], y=outputs[0][0], n=y.length, dt=n/sampleRate
    if(this.last.length!==n) this.last=new Float32Array(n)
    let power=0
    if(x) for(let i=0;i<n;i++) power+=x[i]*x[i]
    const rms=Math.sqrt(power/n)
    // Hold syllable peaks across short pauses. Don't chase the noise floor.
    this.envelope=Math.max(rms,this.envelope*Math.exp(-dt/.32))
    this.silent=rms<.002 ? this.silent+dt : 0
    let target=this.manual
    if(this.auto){
      target=this.silent>.35 ? 1 : this.silent>0 ? this.amp :
        Math.min(10,Math.max(1,.125/this.envelope))
    }
    const tau=!this.auto ? .012 : target<this.amp ? .035 : .32
    const step=(target-this.amp)*(1-Math.exp(-dt/tau))/n
    let peak=0
    for(let i=0;i<n;i++){
      this.amp+=step
      y[i]=x ? x[i]*this.amp : 0
      peak=Math.max(peak,Math.abs(y[i]))
    }
    // One block lookahead. Ramp down before a loud transient arrives.
    const ceiling=.89/Math.max(.89,peak,this.peak)
    const end=Math.min(ceiling,1-(1-this.limit)*Math.exp(-dt/.12))
    for(let i=0;i<n;i++){
      const prev=this.last[i]
      this.last[i]=y[i]
      y[i]=prev*(this.limit+(end-this.limit)*(i+1)/n)
    }
    this.peak=peak
    this.limit=end
    return true
  }
}
registerProcessor('voice-level',VoiceLevel)
