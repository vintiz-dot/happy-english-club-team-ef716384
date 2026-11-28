import { ClassSelectorModal } from "@/components/vocabulary/ClassSelectorModal";
import { VocabularyIndex } from "@/components/vocabulary/VocabularyIndex";
import { VocabularyPractice } from "@/components/vocabulary/VocabularyPractice";
import { WordExplorer } from "@/components/vocabulary/WordExplorer";
import { useVocabularyStore } from "@/hooks/useVocabularyStore";
import { useAuth } from "@/hooks/useAuth";
import { Page, PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { useCopy } from "@/lib/copy/useCopy";
import Layout from "@/components/Layout";
import { SrsReviewDeck } from "@/components/student/SrsReviewDeck";

/** The shell's <main> already carries the gutters and the top padding (as the home's Pages do). */
const FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";

/**
 * Smart Vocabulary: a child's word bank and practice, and ALSO the teacher's /vocabulary page, so every behaviour
 * stays: the class picker, the explorer, the bank, practice, and the Fix-It deck. Aurelia STU-DOING changes the
 * frame only: a serif title with one line of figures, tabs with the brass underline, the Vietnamese beneath for the
 * bands that ask for it (staff never do).
 */
export default function Vocabulary() {
  const { user } = useAuth();
  const { en } = useCopy();
  const store = useVocabularyStore(user?.id);
  const stats = store.getStats();
  const wordsForReview = store.getWordsForReview();

  return (
    <Layout title="Smart Vocabulary">
      <ClassSelectorModal userId={user?.id} />
      <Page variant="reading" className={FIT}>
        <PageHeader
          title={<Bi k="voc.title" />}
          description={stats.total > 0 ? undefined : <Bi k="voc.sub.empty" />}
          meta={
            stats.total > 0 ? (
              <>
                <Bi k="voc.words" vars={{ n: stats.total }} />
                <Bi k="voc.mastered" vars={{ n: stats.mastered }} />
                {stats.dueForReview > 0 && <Bi k="voc.due" vars={{ n: stats.dueForReview }} />}
              </>
            ) : undefined
          }
        />

        <UnderlineTabs
          label={en("voc.title")}
          defaultValue="explore"
          items={[
            { value: "explore", label: <Bi k="voc.tab.explore" /> },
            { value: "bank", label: <Bi k="voc.tab.bank" /> },
            // a count of words due for review, as the old badge showed
            { value: "practice", label: <Bi k="voc.tab.practice" />, count: stats.dueForReview > 0 ? stats.dueForReview : undefined },
            { value: "fixit", label: <Bi k="voc.tab.fixit" /> },
          ]}
        >
          <UnderlineTabsContent value="explore" className="mt-6">
            <WordExplorer onWordSaved={store.ingestSavedEntry} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="bank" className="mt-6">
            <VocabularyIndex
              items={store.words}
              onDelete={store.deleteWord}
              onUpdate={store.updateWord}
            />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="practice" className="mt-6">
            <VocabularyPractice
              words={store.words}
              wordsForReview={wordsForReview}
              onUpdateMastery={store.updateMastery}
            />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="fixit" className="mt-6">
            <SrsReviewDeck />
          </UnderlineTabsContent>
        </UnderlineTabs>
      </Page>
    </Layout>
  );
}
