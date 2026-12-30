// Canonicalize only the two known public production hosts; local and domestic deployments retain their own origins.
export const SITE_ROUTES=['/','/source-links','/benefits','/insights','/resources','/tools','/research','/practice'];
export function canonicalOrigin(req){
 const u=new URL(req.url);
 return ['aiwaik.cn','www.aiwaik.cn','ai-shop-factory.yanshifengcodex.workers.dev'].includes(u.hostname)?'https://aiwaik.cn':u.origin;
}
export function pageMetadata(req){
 const u=new URL(req.url),path=u.pathname;
 if(!SITE_ROUTES.includes(path))return ['/account','/favorites','/search','/request','/orders'].includes(path)?'<meta name="robots" content="noindex,follow">':'';
 if(path==='/research'&&u.searchParams.has('id'))return '';
 const target=new URL(path,canonicalOrigin(req));
 // Preserve only content-identifying query parameters; tracking and user-specific parameters are excluded.
 const keys=path==='/insights'?['category','lesson','article']:path==='/benefits'?['item']:path==='/source-links'?['article']:path==='/resources'?['kit']:path==='/practice'?['route']:[];
 for(const key of keys){const value=u.searchParams.get(key);if(value&&(path==='/practice'?['copy','poster','check'].includes(value):(path==='/source-links'&&key==='article'?/^ch[0-9]{4,6}\.md$/:/^[a-zA-Z0-9_-]{1,120}$/).test(value)))target.searchParams.set(key,value)}
 const href=target.href.replace(/&/g,'&amp;');
 return '<link rel="canonical" href="'+href+'"><meta property="og:url" content="'+href+'">';
}
