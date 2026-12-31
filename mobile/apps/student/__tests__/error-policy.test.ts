import { privateReport } from '../lib/error-policy';

test.each(['chat.refresh','student-text'])('strips sensitive context from %s', message=>{
  const source={message,user:{email:'student-text'},breadcrumbs:[{message:'student-text'}],
    exception:{values:[{type:'student-text',value:'student-text',stacktrace:{frames:[{filename:'student-text',lineno:12}]}}]}};
  const json=JSON.stringify(privateReport(source));
  expect(json).not.toContain('student-text');
  expect(json).toContain(message==='chat.refresh'?message:'lineno');
});
