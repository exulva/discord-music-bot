<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d6025763fbe37f04d88457b514235036c565d9bb41028802ca1d27d1f14bee2b -->

# Türkçe Duyuru Botu

Discord sunucularında slash komutuyla embed duyuruları gönderen bir bottur.

## Kurulum

1. Node.js 22.12 veya üstünü kurun ve bu klasörde npm ci çalıştırın.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:faefd4823c51db7dc99b7ccd3071ad4bd5a912f64d5e692f7679f4a63c7df8c6 -->

2. [Discord Developer Portal](https://discord.com/developers/applications) üzerinden bir uygulama ve bot oluşturun. Bot tokenini alın.
3. .env.example dosyasını .env olarak kopyalayın ve DISCORD_TOKEN alanını doldurun. İsterseniz CLIENT_ID alanına uygulamanın **Application ID** değerini yazabilirsiniz; boşsa otomatik alınır. Tokeninizi kimseyle paylaşmayın.

<!-- /coderabbit-ai-generated:v1 -->
4. Botu OAuth2 URL Generator ile bot ve applications.commands kapsamlarını seçerek sunucunuza ekleyin. Botun duyuru kanalında **Kanalı Görüntüle**, **Mesaj Gönder** ve **Bağlantı Yerleştir** yetkileri olmalı. Herkesi etiketlemek için ayrıca **@everyone, @here ve Tüm Rolleri Etiketle** yetkisi gerekir.
5. npm run deploy-commands ile komutu kaydedin. Tek bir sunucuda hızlı kurulum için önce .env dosyasında GUILD_ID alanına sunucu kimliğini yazın. Alan boşsa komut global kaydedilir; Discord'da görünmesi zaman alabilir.
6. npm start ile botu çalıştırın. Botun komutları karşılaması için süreç çalışır durumda kalmalıdır.

Komut kaydı, seçilen kapsamda bu uygulamanın mevcut slash komutlarının listesini bu projenin komutlarıyla değiştirir. Sunucu ve global kayıtlar ayrı kapsamlardır.

## Kullanım

Bir sunucuda /duyuru yazın:

- baslik: Embed başlığı (zorunlu).
- mesaj: Duyuru metni (zorunlu).
- herkes: True seçilirse @everyone bildirimi gönderilir (isteğe bağlı, varsayılan kapalı).
- kanal: Hedef yazı veya duyuru kanalı (isteğe bağlı, varsayılan mevcut kanal).

Komutu kullanan kişinin hedef kanalda **Kanalı Görüntüle** ve **Mesajları Yönet** yetkileri olmalıdır. @everyone için hem kullanıcının hem botun hedef kanalda ilgili etiketleme yetkisi olmalıdır. Komut sonucu yalnızca komutu kullanan kişiye gösterilir.

Discord, yalnızca embed içindeki etiketlerden bildirim göndermez. Bu nedenle herkes açıldığında @everyone hem embed içinde gösterilir hem de bildirimin çalışması için mesaj içeriğine eklenir. Metne elle yazılan etiketler bildirim oluşturmaz.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:28df59b9c2796343365b46d38643eb5e1512f2ff44ddd00b5551bb699b99b319 -->

## Discloud ile barındırma

Discloud'un ücretsiz planı bot barındırmayı destekler; bellek ve otomatik yeniden başlatma gibi plan sınırlamaları vardır. Depodaki discloud.config, komutu kaydedip botu başlatacak şekilde hazırlanmıştır.

1. Kodu GitHub'a yayınlayın ve [Discloud](https://discloud.com/dashboard) hesabı oluşturun.
2. Discloud panelinde GitHub hesabınızı bağlayın, uygulama yükleme menüsünden GitHub'ı seçin ve bu depoyu ve yayınladığınız dalı seçin.
3. Yükleme ekranındaki ortam değişkenlerine DISCORD_TOKEN adını ve bot tokenini girin. GitHub Secrets değeri Discloud'a otomatik aktarılmaz.
4. Yüklemeyi tamamlayın ve Discloud panelinde botun çalıştığını kontrol edin.

Tokeni artık göremiyorsanız Discord Developer Portal'da sıfırlayıp yenisini kullanabilirsiniz; sıfırlama eski tokeni geçersiz kılar. Ücretsiz planda otomatik yeniden başlatma bulunmaz.

## Test

npm test

<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->