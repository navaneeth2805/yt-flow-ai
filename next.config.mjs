const backend=process.env.API_ORIGIN||'http://127.0.0.1:'+(process.env.API_PORT||4313);
export default {devIndicators:false, poweredByHeader:false, async rewrites(){return [{source:'/api/:path*',destination:backend+'/api/:path*'}];}};
