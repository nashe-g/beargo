// Emit 20 ms mono frames at 16 kHz regardless of the hardware sample rate.
// Average the input samples overlapping each output sample before decimation.
class Capture extends AudioWorkletProcessor {
 constructor(){
  super()
  this.frame=new Int16Array(320)
  this.at=this.weight=this.sum=0
 }
 process(inputs){
  const samples=inputs[0]?.[0]
  if(!samples)return true
  const ratio=sampleRate/16000
  for(const x of samples){
   let left=1
   while(left>1e-7){
    const take=Math.min(left,ratio-this.weight)
    this.weight+=take;this.sum+=take*x;left-=take
    if(this.weight>=ratio-1e-7){
     this.frame[this.at++]=Math.round(32767*Math.max(-1,Math.min(1,this.sum/ratio)))
     this.weight=this.sum=0
     if(this.at===320){
      this.port.postMessage(this.frame,[this.frame.buffer])
      this.at=0;this.frame=new Int16Array(320)
     }
    }
   }
  }
  return true
 }
}
registerProcessor('beargo-pcm',Capture)
