// Private service binding only. No public URL, D1 access or user authentication
// secrets. The teacher authenticates and meters the student before dispatch.
const model='@cf/google/gemma-4-26b-a4b-it';
export default {
 async fetch(request,env){
  if(request.method!=='POST'||new URL(request.url).pathname!=='/text')return new Response(null,{status:404});
  const body=await request.json().catch(()=>null);
  const messages=body?.messages;
  const tokens=body?.max_completion_tokens;
  if(!Array.isArray(messages)||!messages.length||messages.length>8||
     !messages.every(m=>['system','assistant','user'].includes(m?.role)&&typeof m.content==='string'&&m.content.length<=32000)||
     !Number.isInteger(tokens)||tokens<1||tokens>5200||!Number.isFinite(body.temperature)||body.temperature<0||body.temperature>2)
    return new Response(null,{status:400});
  try{
   const result=await env.AI.run(model,{
     messages:messages.map(({role,content})=>({role,content})),
     temperature:body.temperature,max_completion_tokens:tokens,chat_template_kwargs:{enable_thinking:false}
   });
   const response=result?.response??result?.choices?.[0]?.message?.content;
   if(!response)return new Response(null,{status:502});
   return Response.json({response});
  }catch(error){
   const capacity=/neurons|daily|quota|free allocation|exceeded.*limit/i.test(String(error));
   return new Response(null,{status:capacity?429:503});
  }
 }
};
