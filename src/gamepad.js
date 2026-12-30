// Unified standard Gamepad API adapter feeding directly into the existing
// game.key() controller — zero duplicate physics or conflicting listeners.
export function createGamepadAdapter(game,ui){
  const active=new Set()
  let lastPause=false,lastCam=false,lastLight=false,lastMap=false,lastMode=false,lastSeat=false
  const DEAD=0.22

  function setKey(code,on){
    if(on&&!active.has(code)){active.add(code);game.key(code,true)}
    else if(!on&&active.has(code)){active.delete(code);game.key(code,false)}
  }

  function releaseAll(){
    for(const code of active)game.key(code,false)
    active.clear()
  }

  function poll(api){
    const list=navigator.getGamepads?.()
    if(!list){releaseAll();return}
    let gp=null
    for(let i=0;i<list.length;i++){
      if(list[i]&&list[i].connected){gp=list[i];break}
    }
    if(!gp){releaseAll();return}

    const b=i=>!!gp.buttons[i]?.pressed
    const v=i=>gp.buttons[i]?.value||0
    const ax=gp.axes[0]||0

    // Pause / Resume edge toggle (Start button = 9)
    const pausePressed=b(9)
    if(pausePressed&&!lastPause){
      if(ui.mode==='play')ui.pause()
      else ui.command('play')
    }
    lastPause=pausePressed

    if(ui.mode!=='play'){releaseAll();return}

    // Steering: Left Stick X or D-Pad Left (14) / Right (15)
    setKey('KeyA',ax<-DEAD||b(14))
    setKey('KeyD',ax>DEAD||b(15))

    // Throttle & Brake: RT (7) / D-Pad Up (12) and LT (6) / D-Pad Down (13)
    setKey('KeyW',v(7)>0.15||b(12))
    setKey('KeyS',v(6)>0.15||b(13))

    // Handbrake: A/Cross (0)  |  Nitro: B/Circle (1) or RB (5)
    setKey('Space',b(0))
    setKey('ShiftLeft',b(1)||b(5))

    // Horn: L3 (10)
    if(api?.extras?.sfx){
      api.extras.sfx.setHorn(b(10))
    }

    // Edge-triggered actions
    const camPressed=b(3) // Y / Triangle
    if(camPressed&&!lastCam){game.key('KeyC',true);game.key('KeyC',false)}
    lastCam=camPressed

    const lightPressed=b(2) // X / Square
    if(lightPressed&&!lastLight){game.key('KeyL',true);game.key('KeyL',false)}
    lastLight=lightPressed

    const seatPressed=b(4) // LB
    if(seatPressed&&!lastSeat){game.key('KeyF',true);game.key('KeyF',false)}
    lastSeat=seatPressed

    const mapPressed=b(8) // View / Select
    if(mapPressed&&!lastMap)ui.pause('map')
    lastMap=mapPressed

    const modePressed=b(11) // R3
    if(modePressed&&!lastMode)api?.extras?.cycleDriveMode()
    lastMode=modePressed
  }

  return {poll,releaseAll}
}
