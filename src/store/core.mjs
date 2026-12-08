export function createStore({key,storage,seed,execute,migrate=state=>state,serialize=async action=>action()}) {
  const listeners=new Set();

  function read() {
    try {
      const value=JSON.parse(storage.getItem(key));
      if(value?.version===1&&value.state&&Number.isInteger(value.revision))return {...value,state:migrate(value.state)};
    } catch {}
    return {version:1,revision:0,state:seed()};
  }

  let snapshot=read();
  const getState=()=>structuredClone(snapshot.state);

  function publish() {
    for(const listener of listeners) {
      try {listener(getState());}
      catch(error) {console.error('状态更新通知失败',error);}
    }
  }

  function refresh() {
    const next=read();
    if(next.revision===snapshot.revision)return;
    snapshot=next;
    publish();
  }

  function commit(change) {
    return serialize(()=>{
      const previous=read();
      const draft=structuredClone(previous.state);
      const result=change(draft);
      const next={version:1,revision:previous.revision+1,state:draft};
      storage.setItem(key,JSON.stringify(next));
      snapshot=next;
      publish();
      return structuredClone(result);
    });
  }

  return {
    getState,refresh,
    subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
    dispatch(actor,type,input={}){
      return commit(draft=>execute(draft,actor,type,input));
    },
    reset(){
      return serialize(()=>{
        const previous=read();
        const next={version:1,revision:previous.revision+1,state:seed()};
        storage.setItem(key,JSON.stringify(next));
        snapshot=next;
        publish();
      });
    },
    setFlags(flags){
      return commit(draft=>{draft.flags={...draft.flags,...flags};});
    }
  };
}

