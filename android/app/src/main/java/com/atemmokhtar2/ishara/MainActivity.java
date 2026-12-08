package com.atemmokhtar2.ishara;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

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

    /**
     * زر الرجوع: لو فيه حاجة مفتوحة في الويب (مشغل أو شيت) تتقفل الأول،
     * والخروج من التطبيق بيحصل من الجذر بس.
     */
    @Override
    public void onBackPressed() {
        if (getBridge() == null) {
            exitApp();
            return;
        }
        getBridge().eval(
            "(function(){try{return window.__isharaBack?!!window.__isharaBack():false;}catch(e){return false;}})()",
            value -> {
                boolean handled = "true".equals(value);
                Log.i("IsharaBack", "handled=" + handled + " value=" + value);
                if (!handled) exitApp();
            }
        );
    }

    private void exitApp() {
        super.onBackPressed();
    }
}
