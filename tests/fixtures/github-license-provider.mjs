// Isolated provider fixture. Never contacts a network or reads real credentials.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const hash = data => createHash('sha1').update(data).digest('hex');
const blobHash = data => hash(Buffer.concat([Buffer.from(`blob ${data.length}\0`), data]));

export function mockGithubRequest(input, options, root) {
    const url = new URL(input);
    const read = name => JSON.parse(fs.readFileSync(root+'/'+name+'.json','utf8'));
    const save = (name,data) => fs.writeFileSync(root+'/'+name+'.json',JSON.stringify(data));
    const exists = name => fs.existsSync(root+'/'+name+'.json');
    const current = read('github');
    const route = url.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
    const method = options.method || 'GET';
    const bytes = value => Buffer.from(value.content,'base64');
    function content(value) {
        if (!value) return new Response(null,{status:404});
        return bytes(value).length > 1_000_000 ? Response.json({sha:value.sha,content:'',encoding:'none',size:bytes(value).length})
            : Response.json({...value,encoding:'base64'});
    }
    const rejected = () => exists('reject-write');
    if (route.startsWith('/contents/') && method==='GET' && !url.searchParams.has('ref')) return content(current);
    if (route.startsWith('/contents/') && method==='PUT') {
        if (exists('contents-unavailable')) return new Response(null,{status:500});
        const body=JSON.parse(options.body);
        if (body.sha!==current.sha) return new Response(null,{status:409});
        if (rejected()) return new Response(null,{status:503});
        const data=Buffer.from(body.content,'base64'),sha=blobHash(data);
        save('github',{sha,content:body.content});
        if(exists('git-objects')) {
            const objects=read('git-objects'),parent=objects.head;
            objects.blobs[sha]=body.content;
            const tree={...objects.trees[objects.commits[parent].tree.sha],'mng-license-backup.enc':sha};
            const treeSha=hash(JSON.stringify(tree));objects.trees[treeSha]=tree;
            const head=hash(parent+treeSha);objects.commits[head]={tree:{sha:treeSha},parents:[parent]};objects.head=head;
            save('git-objects',objects);
        }
        if (exists('lost-ack')) throw new Error('simulated lost acknowledgement');
        return Response.json({content:{sha}});
    }
    if (route==='' && method==='GET') return Response.json({default_branch:'main'});
    if (route==='/git/blobs/'+current.sha && method==='GET') {
        if (options.headers?.Accept==='application/vnd.github.raw+json') return new Response(bytes(current));
        return Response.json({...current,encoding:'base64'});
    }
    let objects=exists('git-objects')?read('git-objects'):{blobs:{},trees:{},commits:{},head:null};
    if (!objects.head) {
        const tree=hash('test initial tree');
        objects.trees[tree]={'mng-license-backup.enc':current.sha};
        objects.blobs[current.sha]=current.content;
        objects.head=hash('test initial commit');
        objects.commits[objects.head]={tree:{sha:tree},parents:[]};
    }
    const persist=()=>save('git-objects',objects);
    if (route==='/git/ref/heads/main') {persist();return Response.json({object:{sha:objects.head}});}
    if (route.startsWith('/git/commits/') && method==='GET') {
        const commit=objects.commits[route.split('/').pop()];
        return commit?Response.json(commit):new Response(null,{status:404});
    }
    if (route.startsWith('/contents/') && method==='GET') {
        const commit=objects.commits[url.searchParams.get('ref')];
        const sha=commit&&objects.trees[commit.tree.sha]['mng-license-backup.enc'];
        return content(sha?{sha,content:objects.blobs[sha]}:null);
    }
    if (route.startsWith('/git/blobs/') && method==='GET') {
        const sha=route.split('/').pop(),data=objects.blobs[sha];
        if (!data) return new Response(null,{status:404});
        return options.headers?.Accept==='application/vnd.github.raw+json'?new Response(Buffer.from(data,'base64'))
            :Response.json({sha,content:data,encoding:'base64'});
    }
    if (method==='POST' && route==='/git/blobs') {
        if (rejected()) return new Response(null,{status:503});
        const body=JSON.parse(options.body),data=Buffer.from(body.content,'base64'),sha=blobHash(data);
        objects.blobs[sha]=body.content;persist();return Response.json({sha});
    }
    if (method==='POST' && route==='/git/trees') {
        const body=JSON.parse(options.body),tree={...objects.trees[body.base_tree]};
        for(const row of body.tree) tree[row.path]=row.sha;
        const sha=hash(JSON.stringify(tree));objects.trees[sha]=tree;persist();return Response.json({sha});
    }
    if (method==='POST' && route==='/git/commits') {
        const body=JSON.parse(options.body),sha=hash(JSON.stringify(body));
        objects.commits[sha]={tree:{sha:body.tree},parents:body.parents};persist();return Response.json({sha});
    }
    if (method==='PATCH' && route==='/git/refs/heads/main') {
        if (rejected()) return new Response(null,{status:503});
        const body=JSON.parse(options.body);
        if(body.force!==false||!objects.commits[body.sha]?.parents.includes(objects.head)) return new Response(null,{status:422});
        objects.head=body.sha;persist();
        const sha=objects.trees[objects.commits[body.sha].tree.sha]['mng-license-backup.enc'];
        save('github',{sha,content:objects.blobs[sha]});
        if(exists('lost-ack')) throw new Error('simulated lost acknowledgement');
        return Response.json({object:{sha:body.sha}});
    }
    throw new Error('Unexpected test GitHub endpoint: '+method+' '+route);
}
