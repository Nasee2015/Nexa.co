import * as React from "react";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import {
  AdvancedFilterPanel,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CategoryFilter,
  Checkbox,
  DataTable,
  DeleteConfirmationDialog,
  EmptyState,
  LoadingState,
  PageHeader,
  RecordFormModal,
  SelectField,
  StatusBadge,
  Switch,
  TableSearch,
  TextareaField,
  TextInputField,
  type DataTableColumn,
} from "@/components";
import { toast, useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import {
  answerCrmFaqQuestion,
  deleteCrmFaq,
  fetchCrmFaqQuestions,
  saveCrmFaq,
  toggleCrmFaqActive,
} from "@/services";
import type { CrmFaqQuestionRecord, CrmFaqRecord } from "@/types";
import { formatDateTime, hasAuthRolePermission, normalizeErrorMessage, validateRequired } from "@/utils";

export const FaqManagementPage: React.FC = () => {
  const { session } = useAuth();
  const { workspace } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const canManageFaqs = session ? hasAuthRolePermission(session.role, "manage_faqs") : false;

  const [searchQuery, setSearchQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");

  const [editingFaq, setEditingFaq] = React.useState<CrmFaqRecord | null>(null);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [categoryInput, setCategoryInput] = React.useState("");
  const [questionInput, setQuestionInput] = React.useState("");
  const [answerInput, setAnswerInput] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<CrmFaqRecord | null>(null);

  const [questionsQueue, setQuestionsQueue] = React.useState<CrmFaqQuestionRecord[]>([]);
  const [answeringQuestion, setAnsweringQuestion] = React.useState<CrmFaqQuestionRecord | null>(null);
  const [answerText, setAnswerText] = React.useState("");
  const [answerStatus, setAnswerStatus] = React.useState<CrmFaqQuestionRecord["status"]>("Answered");
  const [publishToFaq, setPublishToFaq] = React.useState(true);

  React.useEffect(() => {
    if (!workspace.companyId) return;
    let cancelled = false;
    fetchCrmFaqQuestions(workspace.companyId, workspace.employees)
      .then((rows) => {
        if (!cancelled) setQuestionsQueue(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspace.companyId, workspace.employees]);

  const refreshQuestionsQueue = () => {
    if (!workspace.companyId) return;
    void fetchCrmFaqQuestions(workspace.companyId, workspace.employees).then(setQuestionsQueue);
  };

  const questionColumns: DataTableColumn<CrmFaqQuestionRecord>[] = [
    { key: "askedByName", header: "Counsellor", cell: (r) => r.askedByName },
    { key: "category", header: "Category", cell: (r) => <Badge variant="outline">{r.category}</Badge> },
    {
      key: "question",
      header: "Question",
      cell: (r) => (
        <div>
          <p className="font-medium text-foreground">{r.question}</p>
          {r.details ? <p className="text-xs text-muted-foreground">{r.details}</p> : null}
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    { key: "createdAt", header: "Submitted", cell: (r) => formatDateTime(r.createdAt) },
    {
      key: "action",
      header: "Review",
      cell: (row) =>
        canManageFaqs ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setAnsweringQuestion(row);
              setAnswerText(row.answerText || "");
              setAnswerStatus(row.status === "Submitted" ? "Answered" : row.status);
              setPublishToFaq(true);
            }}
          >
            Answer
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">{row.answerText || "Pending"}</span>
        ),
    },
  ];

  const categories = React.useMemo(
    () => Array.from(new Set(roleOps.faqs.map((f) => f.category))).sort(),
    [roleOps.faqs],
  );

  const filteredFaqs = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roleOps.faqs.filter((faq) => {
      if (!canManageFaqs && !faq.isActive) return false;
      const matchesCategory = categoryFilter === "all" || faq.category === categoryFilter;
      const matchesSearch =
        !q ||
        faq.question.toLowerCase().includes(q) ||
        faq.answer.toLowerCase().includes(q) ||
        faq.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [canManageFaqs, categoryFilter, roleOps.faqs, searchQuery]);

  const handleSaveFaq = async () => {
    const err =
      validateRequired("Category")(categoryInput) ||
      validateRequired("Question")(questionInput) ||
      validateRequired("Answer")(answerInput);
    if (err) {
      setFormError(err);
      return;
    }
    if (!workspace.companyId) {
      setFormError("Active company database workspace required.");
      return;
    }

    try {
      await saveCrmFaq({
        companyId: workspace.companyId,
        id: editingFaq?.id,
        category: categoryInput,
        question: questionInput,
        answer: answerInput,
      });
      toast.success(editingFaq ? "FAQ updated" : "FAQ added");
      setIsModalOpen(false);
      roleOps.refresh();
    } catch (e) {
      setFormError(normalizeErrorMessage(e));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM FAQ Knowledge Base"
        description="Searchable course, fee, schedule, and admission answers for Waytone staff."
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "FAQ Management" },
        ]}
        actions={
          canManageFaqs ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingFaq(null);
                setCategoryInput("");
                setQuestionInput("");
                setAnswerInput("");
                setFormError(null);
                setIsModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add FAQ
            </Button>
          ) : null
        }
      />

      <AdvancedFilterPanel
        activeFilterCount={(searchQuery ? 1 : 0) + (categoryFilter !== "all" ? 1 : 0)}
        onReset={() => {
          setSearchQuery("");
          setCategoryFilter("all");
        }}
      >
        <div className="space-y-1 sm:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">Search FAQs</span>
          <TableSearch
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder="Search question, answer, or category..."
          />
        </div>
        <CategoryFilter
          label="Category"
          allLabel="All Categories"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={categories.map((c) => ({ value: c, label: c }))}
        />
      </AdvancedFilterPanel>

      {roleOps.isLoading ? <LoadingState rows={4} /> : null}

      {!roleOps.isLoading && filteredFaqs.length === 0 ? (
        <EmptyState
          title="No FAQs Found"
          description="Marketing Managers and CEOs can add categorized FAQs here."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredFaqs.map((faq) => (
            <Card key={faq.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <Badge variant="info">{faq.category}</Badge>
                    <CardTitle className="text-base">{faq.question}</CardTitle>
                  </div>
                  <StatusBadge
                    status={faq.isActive ? "active" : "inactive"}
                    label={faq.isActive ? "Active" : "Inactive"}
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="whitespace-pre-line text-sm text-muted-foreground">{faq.answer}</p>
                {canManageFaqs ? (
                  <div className="flex items-center justify-between border-t border-border/70 pt-3">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={faq.isActive}
                        aria-label={`Toggle FAQ ${faq.question}`}
                        onCheckedChange={(checked) => {
                          if (!workspace.companyId) return;
                          void toggleCrmFaqActive(workspace.companyId, faq.id, checked)
                            .then(() => {
                              toast.success("FAQ status updated");
                              roleOps.refresh();
                            })
                            .catch((e) => toast.error(normalizeErrorMessage(e)));
                        }}
                      />
                      <span className="text-xs text-muted-foreground">
                        {faq.isActive ? "Visible" : "Hidden"}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingFaq(faq);
                          setCategoryInput(faq.category);
                          setQuestionInput(faq.question);
                          setAnswerInput(faq.answer);
                          setFormError(null);
                          setIsModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(faq)}
                        className="text-destructive"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <RecordFormModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        mode={editingFaq ? "edit" : "add"}
        title={editingFaq ? "Edit FAQ" : "Add FAQ"}
        errorMessage={formError}
        onSubmit={() => {
          void handleSaveFaq();
        }}
      >
        <TextInputField
          id="faq-category"
          label="Category"
          required
          value={categoryInput}
          onChange={setCategoryInput}
          placeholder="e.g., Admissions, Fees, Courses, Schedule"
        />
        <TextInputField
          id="faq-question"
          label="Question"
          required
          value={questionInput}
          onChange={setQuestionInput}
        />
        <TextareaField
          id="faq-answer"
          label="Answer"
          required
          value={answerInput}
          onChange={setAnswerInput}
          rows={4}
        />
      </RecordFormModal>

      <DeleteConfirmationDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        itemName={deleteTarget?.question ?? "FAQ"}
        onConfirmDelete={() => {
          if (!workspace.companyId || !deleteTarget) return;
          void deleteCrmFaq(workspace.companyId, deleteTarget.id)
            .then(() => {
              toast.success("FAQ deleted");
              setDeleteTarget(null);
              roleOps.refresh();
            })
            .catch((e) => toast.error(normalizeErrorMessage(e)));
        }}
      />

      <Card className="border-border bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
            Counsellor Questions Queue ({questionsQueue.length})
          </CardTitle>
          <CardDescription>
            Review submitted FAQ questions from Admission Counsellors, answer them, and optionally publish to the live FAQ library.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            data={questionsQueue}
            columns={questionColumns}
            getRowKey={(r) => r.id}
            emptyTitle="No Counsellor Questions Submitted"
            emptyDescription="Questions submitted via Ask a Question on the Counsellor Dashboard appear here."
          />
        </CardContent>
      </Card>

      <RecordFormModal
        open={answeringQuestion !== null}
        onOpenChange={(open) => {
          if (!open) setAnsweringQuestion(null);
        }}
        mode="edit"
        title="Answer Counsellor Question"
        description={answeringQuestion?.question}
        submitLabel="Save Response"
        onSubmit={(e) => {
          e.preventDefault();
          if (!workspace.companyId || !answeringQuestion) return;
          void answerCrmFaqQuestion({
            companyId: workspace.companyId,
            questionId: answeringQuestion.id,
            status: answerStatus,
            answerText,
            publishToFaqs: publishToFaq
              ? { category: answeringQuestion.category, question: answeringQuestion.question }
              : null,
          })
            .then(() => {
              toast.success("Response saved cleanly");
              setAnsweringQuestion(null);
              refreshQuestionsQueue();
              roleOps.refresh();
            })
            .catch((err) => toast.error(normalizeErrorMessage(err)));
        }}
      >
        <SelectField
          label="Question Status"
          required
          value={answerStatus}
          onChange={(val) => setAnswerStatus(val as CrmFaqQuestionRecord["status"])}
          options={[
            { value: "Submitted", label: "Submitted" },
            { value: "Under Review", label: "Under Review" },
            { value: "Answered", label: "Answered" },
            { value: "Closed", label: "Closed" },
          ]}
        />
        <TextareaField
          label="Answer"
          required
          rows={4}
          value={answerText}
          onChange={setAnswerText}
          placeholder="Write verified response for the counselling team..."
        />
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
          <Checkbox
            checked={publishToFaq}
            onCheckedChange={(checked) => setPublishToFaq(Boolean(checked))}
          />
          <span>Also publish this Q&amp;A as an active FAQ in the Knowledge Base</span>
        </label>
      </RecordFormModal>
    </div>
  );
};
