// migrate_partner_sent_shares.js
// 既存の partner-client 関連付けに対して、sent_shares collection を作成するスクリプト
// 注意: Firebase Admin SDK で実行してください（サーバー側）

const admin = require('firebase-admin');
const serviceAccount = require('./path/to/service-account-key.json'); // Firebase Admin SDK の認証ファイルを指定

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function migrateSentShares() {
    console.log('Migration を開始します...');

    try {
        // すべての partner を取得
        const partnersSnapshot = await db.collection('allowed_users')
            .where('userSettings.partner', '==', true)
            .get();

        console.log(`パートナーが見つかりました: ${partnersSnapshot.size} 件`);

        for (const partnerDoc of partnersSnapshot.docs) {
            const partnerId = partnerDoc.id;
            const partnerData = partnerDoc.data();
            const clientInfo = partnerData.client_info || [];

            console.log(`\nパートナー ${partnerId} の client_info: ${clientInfo.length} 件`);

            for (const assignment of clientInfo) {
                const clientId = assignment.assignedClient_seq;

                // client document を取得
                try {
                    const clientDoc = await db.collection('allowed_users').doc(clientId).get();

                    if (!clientDoc.exists) {
                        console.warn(`  ⚠️  client ${clientId} が見つかりません`);
                        continue;
                    }

                    const clientData = clientDoc.data();
                    const clientDisplayName = clientData.displayName || clientData.email || clientId;
                    const clientEmail = clientData.email || '';

                    // sent_shares collection に entry を作成
                    const sentShareRef = db.collection('allowed_users')
                        .doc(partnerId)
                        .collection('sent_shares')
                        .doc(clientId);

                    const existingShare = await sentShareRef.get();

                    if (existingShare.exists) {
                        console.log(`  ✓ sent_shares/${clientId} は既に存在します（スキップ）`);
                    } else {
                        await sentShareRef.set({
                            toUid: clientId,
                            toDisplayName: clientDisplayName,
                            toEmail: clientEmail,
                            sharedAt: admin.firestore.FieldValue.serverTimestamp()
                        });
                        console.log(`  ✓ sent_shares/${clientId} を作成しました`);
                    }

                } catch (error) {
                    console.error(`  ❌ Error processing client ${clientId}:`, error.message);
                }
            }
        }

        console.log('\n✅ Migration が完了しました');

    } catch (error) {
        console.error('Migration エラー:', error);
        process.exit(1);
    }
}

// 実行
migrateSentShares().then(() => {
    console.log('Process が終了します');
    process.exit(0);
}).catch(error => {
    console.error('予期しないエラー:', error);
    process.exit(1);
});
