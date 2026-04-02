import { OneCLI } from '@onecli-sh/sdk';
const onecli = new OneCLI({ url: 'http://localhost:10254' });
(async () => {
    const args: string[] = [];
    const res = await onecli.applyContainerConfig(args, { addHostMapping: false, agent: 'test' });
    console.log(res);
    console.log(args);
})();
