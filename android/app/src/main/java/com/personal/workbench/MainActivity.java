package com.personal.workbench;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 注册本地安全存储插件（Keystore 加密保存 API Key），需在 super.onCreate 之前完成
        registerPlugin(SecureStorePlugin.class);
        super.onCreate(savedInstanceState);
        // 界面按固定尺寸排版：不跟随系统「字体大小」放大文字，避免设置项文字与右侧控件挤在一起
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().getSettings().setTextZoom(100);
        }
    }
}
