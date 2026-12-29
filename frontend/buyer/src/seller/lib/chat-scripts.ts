// What the native Chats screens ask the web page underneath to do.
const type = (selector: string, value: string) => `(()=>{const i=document.querySelector(${JSON.stringify(selector)});if(!i)return;Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),'value').set.call(i,${JSON.stringify(value)});i.dispatchEvent(new Event('input',{bubbles:true}))})()`;
export const typeSearch = (value: string) => type('.search-field.standalone input', value);
export const typeMessage = (value: string) => type('.chat-page textarea', value);
// The message is typed first, and sent once the web page has taken it in.
export const sendMessage = (value: string) => `${typeMessage(value)};setTimeout(()=>document.querySelector('.chat-page form')?.requestSubmit(),80)`;
export const clickNth = (selector: string, index = 0) => `document.querySelectorAll(${JSON.stringify(selector)})[${Number(index)}]?.click()`;
