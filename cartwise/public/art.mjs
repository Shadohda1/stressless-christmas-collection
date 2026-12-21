// Each frame is a concept illustration. The link opens the actual manufacturer's page.
const frames = ['31377','60486','31394','10344','31376','31173','31170','60512','10343']
export function illustration(item) {
  const index=frames.indexOf(item.id)
  if(index>=0) return '<span aria-hidden="true" class="scene frame'+index+'"></span>'
  return '<img class="art" src="./'+(item.kind==='watch'?'watch':'handset')+'.svg" alt="">'
}
