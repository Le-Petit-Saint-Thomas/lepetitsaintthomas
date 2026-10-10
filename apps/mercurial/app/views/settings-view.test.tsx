import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it,vi } from 'vitest';
import { SettingsView } from './settings-view';
vi.mock('../sign-out-button',()=>({SignOutButton:()=>null}));
it('scheduled sources show actionable status without direct OAuth or technical account details',()=>{
  const html=renderToStaticMarkup(<SettingsView gmailLoading={false} onRefreshGmail={()=>{}} onRefreshOneGmail={()=>{}} onDisconnectGmail={()=>{}} gmailConnections={[{id:'PRIVATE_INTERNAL_ID',transport:'codex-subscription',scheduleManaged:true,emailAddress:'admin@lepetitsaintthomas.com',status:'reauth_required',syncState:'error',progress:{processedMessages:1,totalMessages:2},discoveredDocuments:1,importedDocuments:0,duplicateDocuments:0,failureCount:1,lastError:'codex_suspended'}]}/>);
  expect(html).toContain('Import quotidien');expect(html).toContain('ChatGPT');expect(html).toContain('en pause');
  expect(html).not.toContain('google/connect');expect(html).not.toContain('PRIVATE_INTERNAL_ID');expect(html).not.toContain('codex-subscription');expect(html).not.toContain('gpt-6.1');
});
