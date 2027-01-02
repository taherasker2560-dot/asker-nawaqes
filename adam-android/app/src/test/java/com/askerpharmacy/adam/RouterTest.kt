package com.askerpharmacy.adam

import com.askerpharmacy.adam.Router.Way
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Who answers what he says (Router.kt). Made-up names only: the repository is public. */
class RouterTest {
    private fun all(w: Way, vararg s: String) { for (x in s) assertEquals(x, w, Router.way(x)) }

    @Test fun thePhoneItself() = all(Way.PHONE, "اتصل بمحمد", "رن على مخزن س", "كلّم أحمد", "آدم، اتصل بيه", "ممكن تتصل بالمخزن", "اظبط منبه الساعة 7", "صحّيني الساعة 6", "اعمل مؤقت 10 دقايق",
        "فكرني بكرة أكلم المخزن", "افتحلي النواقص", "افتح الواتساب", "افتح حساب عميل تجربة", "اقرالي النواقص العامة", "اقرا الحقيبة", "غيّر اللون أخضر", "خلي الوضع الليلي", "اقفل اللاب", "طفي الكمبيوتر")

    @Test fun aPriceIsQuick() = all(Way.QUICK, "بانادول اكسترا بكام؟", "سعر كونجستال كام", "وسعره كام", "بكام ده", "عندنا كام علبة أوجمنتين؟", "عندنا منه كام", "أوجمنتين فاضل منه كام", "فيه علبة بانادول", "طيب وبكام")

    @Test fun theRestIsTheConversation() = all(Way.PAGE, "حساب عميل تجربة كام", "عليه كام", "رصيد مورد تجربة", "واشترينا منين", "اشترينا بانادول بكام", "بانادول بكام واشتريناه بكام", "بانادول خصمه كام", "مبيعات امبارح كام",
        "كسبنا كام الشهر ده", "المسحوبات كام", "المصروفات كام النهارده", "سجل دفعة 300 من عميل تجربة", "بيع علبة بانادول لعميل تجربة", "غير سعر بانادول خليه 50", "ارفع سعر كونجستال", "عدل اسم العميل", "حوّل 500 من الدرج للخزنة",
        "ادفع لمورد تجربة ألف", "ضيف بانادول للنواقص", "شيل كونجستال من النواقص", "ابعت رسالة لعميل تجربة", "كلمني عن المبيعات", "ايه أخبار النهارده", "الفواتير اللي لسه ما دخلتش", "اطبع باركود بانادول", "سعر بانادول كان كام السنة اللي فاتت",
        "إيه بدايل أوجمنتين", "أيوه", "لا", "خليها 400", "ازيك", "", "اقفل اليوم", "اقفل حساب عميل تجربة", "سعر بانادول وسعر كونجستال وسعر بروفين وسعر كتافلام عندنا بكام دلوقتي")

    @Test fun aSentenceCannotBeSaidInNoTime() {
        // measured on the natural voice: 66 to 89 ms a letter. Half a sentence is not a sentence
        assertTrue(Natural.longEnough(100, 8900)); assertTrue(Natural.longEnough(100, 6600)); assertFalse(Natural.longEnough(100, 4400)); assertFalse(Natural.longEnough(100, 2900)); assertFalse(Natural.longEnough(300, 9900))
    }
}
