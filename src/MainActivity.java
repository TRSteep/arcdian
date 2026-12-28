package org.trsteep.pogoda;

import android.app.Activity;
import android.os.*;
import android.webkit.*;
import android.location.*;
import android.content.pm.PackageManager;
import android.Manifest;
import java.net.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public class MainActivity extends Activity implements LocationListener {
    private static final String ROOT="https://app.local/";
    private static final String PERM=Manifest.permission.ACCESS_COARSE_LOCATION;
    private final ExecutorService pool=Executors.newFixedThreadPool(4);
    private final Handler main=new Handler(Looper.getMainLooper());
    private WebView web;
    private LocationManager manager;
    private String locationLanguage="en";
    private int pending=-1;
    private final Runnable timeout=()->finishLocation(null);

    public void onCreate(Bundle state){
        super.onCreate(state);
        manager=getSystemService(LocationManager.class);
        web=new WebView(this);
        web.setBackgroundColor(0xff101e32);
        android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
        frame.setBackgroundColor(0xff142a43);
        frame.addView(web);
        frame.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(ROOT)){
                    String name=url.substring(ROOT.length());
                    if(name.matches("index[.]html|style[.]css|locales[.]js|app[.]js|core[.]js")){
                        String type=name.endsWith("js")?"application/javascript":name.endsWith("css")?"text/css":"text/html";
                        try{return new WebResourceResponse(type,"UTF-8",getAssets().open(name));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        web.addJavascriptInterface(new Bridge(),"Android");
        setContentView(frame);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::onBackPressed);
        web.loadUrl(ROOT+"index.html");
    }
    private void reply(int id,String result){
        main.post(()->{
            if(web!=null)web.evaluateJavascript("window.receive && receive("+id+","+JSONObject.quote(result)+")",null);
        });
    }
    private String fetch(String link)throws IOException{
        HttpURLConnection c=(HttpURLConnection)new URL(link).openConnection();
        c.setConnectTimeout(6000);
        c.setReadTimeout(9000);
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("User-Agent","Arcadian/0.5.7 Android org.trsteep.pogoda");
        try(BufferedReader reader=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){
            StringBuilder b=new StringBuilder();
            String line;
            while((line=reader.readLine())!=null){
                b.append(line);
                if(b.length()>1500000)throw new IOException();
            }
            return b.toString();
        }finally{c.disconnect();}
    }
    public class Bridge {
        @JavascriptInterface public void query(int id,String type,String value,double lat,double lon,String language){
            String lang=language.matches("[a-z]{2,3}")?language:"en";
            pool.execute(()->{
                try{
                    if(!(Math.abs(lat)<=90 && Math.abs(lon)<=180))throw new IOException();
                    String link;
                    switch(type){
                        case "city":
                            if(!value.matches("[0-9]{1,10}"))throw new IOException();
                            link="https://geocoding-api.open-meteo.com/v1/get?id="+value+"&language="+lang;break;
                        case "native":
                            Geocoder geo=new Geocoder(MainActivity.this,Locale.forLanguageTag(lang));
                            org.json.JSONArray matches=new org.json.JSONArray();
                            List<Address> found=geo.getFromLocationName(value,8);
                            if(found!=null)for(Address place:found){
                                if(!place.hasLatitude()||!place.hasLongitude())continue;
                                String name=place.getLocality();
                                if(name==null)name=place.getFeatureName();
                                if(name==null)continue;
                                matches.put(new JSONObject().put("name",name).put("latitude",place.getLatitude())
                                    .put("longitude",place.getLongitude()).put("admin1",place.getAdminArea())
                                    .put("country",place.getCountryName()));
                            }
                            reply(id,new JSONObject().put("results",matches).toString());return;
                        case "ip": link="https://ipwho.is/?lang="+lang;break;
                        case "search": link="https://geocoding-api.open-meteo.com/v1/search?count=12&language="+lang+"&name="+URLEncoder.encode(value,"UTF-8");break;
                        case "metar":
                            double x=Math.min(5,.38/Math.cos(Math.toRadians(lat)));
                            link=String.format(Locale.US,"https://aviationweather.gov/api/data/metar?bbox=%.4f,%.4f,%.4f,%.4f&format=json&hours=2",
                              Math.max(-90,lat-.38),Math.max(-180,lon-x),Math.min(90,lat+.38),Math.min(180,lon+x));break;
                        case "weather":
                            link="https://api.open-meteo.com/v1/forecast?latitude="+lat+"&longitude="+lon+
                            "&hourly=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_direction_10m,relative_humidity_2m,precipitation_probability&wind_speed_unit=ms&models=gfs_seamless,ecmwf_ifs025,icon_seamless&timezone=auto&forecast_days=6";break;
                        default: throw new IOException();
                    }
                    reply(id,fetch(link));
                }catch(Exception e){reply(id,"");}
            });
        }
        @JavascriptInterface public void locate(int id,String lang){
            main.post(()->{
                if(pending!=-1){reply(id,"");return;}
                locationLanguage=lang;
                pending=id;
                if(checkSelfPermission(PERM)==PackageManager.PERMISSION_GRANTED) locateNow();
                else requestPermissions(new String[]{PERM},7);
            });
        }
        @JavascriptInterface public void exit(){main.post(()->finish());}
    }
    public void onRequestPermissionsResult(int code,String[] p,int[] results){
        super.onRequestPermissionsResult(code,p,results);
        if(code==7)locateNow();
    }
    private void locateNow(){
        if(checkSelfPermission(PERM)==PackageManager.PERMISSION_GRANTED){
            try{
                for(String provider:new String[]{"fused","network","passive"}){
                    if(!manager.isProviderEnabled(provider))continue;
                    Location last=manager.getLastKnownLocation(provider);
                    if(last!=null && SystemClock.elapsedRealtimeNanos()-last.getElapsedRealtimeNanos()<900000000000L){
                        finishLocation(last);return;
                    }
                    if(!provider.equals("passive")){
                        manager.requestLocationUpdates(provider,0,0,this);
                        main.postDelayed(timeout,8500);return;
                    }
                }
            }catch(RuntimeException ignored){}
        }
        finishLocation(null);
    }
    private void finishLocation(Location l){
        main.removeCallbacks(timeout);
        if(pending==-1)return;
        int id=pending;pending=-1;
        manager.removeUpdates(this);
        if(l==null){reply(id,"");return;}
        double lat=Math.round(l.getLatitude()*1000)/1000d,lon=Math.round(l.getLongitude()*1000)/1000d;
        pool.execute(()->{
            String name="";
            try{
                List<Address> list=new Geocoder(this,Locale.forLanguageTag(locationLanguage)).getFromLocation(lat,lon,1);
                if(list!=null&&!list.isEmpty()&&list.get(0).getLocality()!=null)name=list.get(0).getLocality();
            }catch(Exception ignored){}
            reply(id,"{\"name\":"+JSONObject.quote(name)+",\"lat\":"+lat+",\"lon\":"+lon+"}");
        });
    }
    public void onLocationChanged(Location l){finishLocation(l);}
    public void onProviderDisabled(String p){}
    public void onProviderEnabled(String p){}
    public void onStatusChanged(String p,int s,Bundle b){}
    public void onBackPressed(){web.evaluateJavascript("window.back ? back() : Android.exit()",null);}
    protected void onResume(){super.onResume();if(web!=null)web.evaluateJavascript("window.refresh && refresh()",null);}
    protected void onDestroy(){
        main.removeCallbacks(timeout);
        manager.removeUpdates(this);
        pool.shutdownNow();
        web.destroy();web=null;
        super.onDestroy();
    }
}
