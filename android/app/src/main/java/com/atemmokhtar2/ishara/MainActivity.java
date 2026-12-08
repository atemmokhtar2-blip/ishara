package com.atemmokhtar2.ishara;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MediaLibraryPlugin.class);
        super.onCreate(savedInstanceState);

        boolean autotest = getIntent() != null && getIntent().getBooleanExtra("autotest", false);
        if (autotest) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (getBridge() == null) return;
                getBridge().eval(
                    "(function(){window.__ISHARA_AUTOTEST__=true;var n=0;var t=setInterval(function(){" +
                    "if(window.__isharaAutotest){clearInterval(t);window.__isharaAutotest();}" +
                    "else if(++n>20){clearInterval(t);console.log('ISHARA_AUTOTEST_MISSING');}},500);})()",
                    null
                );
            }, 1500);
        }
    }
}
