import {
  CheckCircleTwoTone,
  ClockCircleOutlined,
  PaperClipOutlined,
  SearchOutlined,
  SendOutlined,
  UserOutlined,
  CloseOutlined,
  FilePdfOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  Empty,
  Input,
  List,
  Space,
  Tag,
  Typography,
  theme,
} from 'antd';
import React, { useEffect, useMemo, useRef, useState } from 'react';

const { Title, Text } = Typography;
const { TextArea } = Input;

type MessageItem = {
  id: number;
  sender: 'me' | 'other';
  text: string;
  time: string;
  attachmentName?: string;
};

type ConversationRole = 'Student' | 'Tutor' | 'Admin';
type FilterType = 'All' | ConversationRole;

type Conversation = {
  id: number;
  name: string;
  role: ConversationRole;
  course?: string;
  status: 'Online' | 'Offline' | 'Awaiting Reply';
  unread: number;
  lastMessage: string;
  lastTime: string;
  messages: MessageItem[];
};

const initialConversations: Conversation[] = [
  {
    id: 1,
    name: 'Sarah Chen',
    role: 'Student',
    course: 'COMP CO867',
    status: 'Online',
    unread: 2,
    lastMessage:
      'Hey, I`m having trouble with Chapter 4.3. Could you explain the lab instructions?',
    lastTime: '2 min ago',
    messages: [
      {
        id: 1,
        sender: 'other',
        text: 'Hi, I`m having trouble with Chapter 4.3.',
        time: '9:12 AM',
      },
      {
        id: 2,
        sender: 'me',
        text: 'Of course. Which part of the chapter is confusing you?',
        time: '9:14 AM',
      },
      {
        id: 3,
        sender: 'other',
        text:
          'Could you explain the lab instructions? I`m not sure what needs to be submitted.',
        time: '9:16 AM',
      },
    ],
  },
  {
    id: 2,
    name: 'Jordan Roberts',
    role: 'Tutor',
    course: 'MATH 1AA3',
    status: 'Awaiting Reply',
    unread: 0,
    lastMessage:
      'I uploaded the review sheet and session notes for the student.',
    lastTime: '18 min ago',
    messages: [
      {
        id: 1,
        sender: 'me',
        text: 'Thanks for completing today`s session.',
        time: '10:01 AM',
      },
      {
        id: 2,
        sender: 'other',
        text: 'I uploaded the review sheet and session notes for the student.',
        time: '10:08 AM',
        attachmentName: 'Session_Notes.pdf',
      },
    ],
  },
  {
    id: 3,
    name: 'Admissions Support',
    role: 'Admin',
    status: 'Offline',
    unread: 1,
    lastMessage: 'The student profile has now been activated.',
    lastTime: '1 hr ago',
    messages: [
      {
        id: 1,
        sender: 'me',
        text: 'Can you confirm whether the new student profile is active?',
        time: '8:42 AM',
      },
      {
        id: 2,
        sender: 'other',
        text: 'The student profile has now been activated.',
        time: '8:55 AM',
      },
    ],
  },
  {
    id: 4,
    name: 'Ava Patel',
    role: 'Student',
    course: 'ENG 1F90',
    status: 'Offline',
    unread: 0,
    lastMessage: 'Thank you, that explanation helped a lot.',
    lastTime: 'Yesterday',
    messages: [
      {
        id: 1,
        sender: 'other',
        text: 'Thank you, that explanation helped a lot.',
        time: 'Yesterday',
      },
    ],
  },
];

const statusColorMap: Record<Conversation['status'], string> = {
  Online: 'green',
  Offline: 'default',
  'Awaiting Reply': 'orange',
};

const filterOptions: FilterType[] = ['All', 'Student', 'Tutor', 'Admin'];

const MessagesPage: React.FC = () => {
  const { token } = theme.useToken();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterType>('All');
  const [conversations, setConversations] =
    useState<Conversation[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<number>(1);

  const filteredConversations = useMemo(() => {
    const term = search.toLowerCase().trim();

    return conversations.filter((conversation) => {
      const matchesFilter =
        activeFilter === 'All' || conversation.role === activeFilter;

      const matchesSearch =
        !term ||
        conversation.name.toLowerCase().includes(term) ||
        conversation.role.toLowerCase().includes(term) ||
        (conversation.course?.toLowerCase().includes(term) ?? false) ||
        conversation.lastMessage.toLowerCase().includes(term);

      return matchesFilter && matchesSearch;
    });
  }, [search, conversations, activeFilter]);

  useEffect(() => {
    if (!filteredConversations.length) return;

    const selectedStillVisible = filteredConversations.some(
      (conversation) => conversation.id === selectedId,
    );

    if (!selectedStillVisible) {
      setSelectedId(filteredConversations[0].id);
      setSelectedFile(null);
    }
  }, [filteredConversations, selectedId]);

  const selectedConversation =
    filteredConversations.find((conversation) => conversation.id === selectedId) ??
    filteredConversations[0];

  const handleSelectConversation = (id: number) => {
    setSelectedId(id);
    setSelectedFile(null);

    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === id ? { ...conversation, unread: 0 } : conversation,
      ),
    );
  };

  const handleFilterChange = (filter: FilterType) => {
    setActiveFilter(filter);
    setSelectedFile(null);
  };

  const handleAttachClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSend = () => {
    if ((!draft.trim() && !selectedFile) || !selectedConversation) return;

    const messageText = draft.trim();

    const newMessage: MessageItem = {
      id: Date.now(),
      sender: 'me',
      text: messageText,
      time: 'Now',
      attachmentName: selectedFile?.name,
    };

    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === selectedConversation.id
          ? {
              ...conversation,
              lastMessage: selectedFile
                ? `Attachment sent: ${selectedFile.name}`
                : messageText,
              lastTime: 'Now',
              messages: [...conversation.messages, newMessage],
            }
          : conversation,
      ),
    );

    setDraft('');
    handleRemoveFile();
  };

  return (
    <PageContainer
      title="Messages"
      subTitle="Preview of student, tutor, and admin messaging"
    >
      <Card
        style={{
          borderRadius: 24,
          overflow: 'hidden',
          boxShadow: token.boxShadowSecondary,
        }}
        bodyStyle={{ padding: 0 }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '360px 1fr',
            minHeight: 700,
            background:
              'linear-gradient(180deg, rgba(248,250,252,1) 0%, rgba(244,247,251,1) 100%)',
          }}
        >
          <div
            style={{
              borderRight: `1px solid ${token.colorBorderSecondary}`,
              background: 'rgba(255,255,255,0.92)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <div style={{ padding: 20 }}>
              <Title level={4} style={{ margin: 0, marginBottom: 6 }}>
                Chats
              </Title>
              <Text type="secondary">
                Messages, tutoring updates, and support threads
              </Text>

              <Input
                allowClear
                size="large"
                placeholder="Search messages"
                prefix={<SearchOutlined />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  marginTop: 16,
                  borderRadius: 14,
                }}
              />
            </div>

            <Divider style={{ margin: 0 }} />

            <div style={{ padding: '14px 16px 10px' }}>
              <Space wrap>
                {filterOptions.map((filter) => {
                  const label = filter === 'All' ? 'All' : `${filter}s`;
                  const isActive = activeFilter === filter;

                  return (
                    <Tag
                      key={filter}
                      color={isActive ? 'blue' : 'default'}
                      style={{
                        cursor: 'pointer',
                        userSelect: 'none',
                        padding: '6px 12px',
                        borderRadius: 999,
                        fontSize: 13,
                      }}
                      onClick={() => handleFilterChange(filter)}
                    >
                      {label}
                    </Tag>
                  );
                })}
              </Space>
            </div>

            <List
              itemLayout="horizontal"
              dataSource={filteredConversations}
              locale={{ emptyText: <Empty description="No conversations found" /> }}
              style={{ padding: 8 }}
              renderItem={(item) => {
                const selected = item.id === selectedConversation?.id;

                return (
                  <List.Item
                    onClick={() => handleSelectConversation(item.id)}
                    style={{
                      cursor: 'pointer',
                      marginBottom: 8,
                      padding: '14px 14px',
                      borderRadius: 18,
                      background: selected
                        ? 'linear-gradient(180deg, rgba(230,244,255,1) 0%, rgba(240,247,255,1) 100%)'
                        : 'transparent',
                      border: selected
                        ? `1px solid ${token.colorPrimaryBorder}`
                        : '1px solid transparent',
                    }}
                  >
                    <List.Item.Meta
                      avatar={
                        <Badge dot={item.status === 'Online'}>
                          <Avatar
                            size={48}
                            icon={<UserOutlined />}
                            style={{
                              backgroundColor: selected
                                ? token.colorPrimary
                                : token.colorFillSecondary,
                              color: selected ? '#fff' : token.colorText,
                            }}
                          />
                        </Badge>
                      }
                      title={
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 12,
                            marginBottom: 4,
                          }}
                        >
                          <Text strong style={{ fontSize: 14 }}>
                            {item.name}
                          </Text>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {item.lastTime}
                          </Text>
                        </div>
                      }
                      description={
                        <div>
                          <Space size={6} wrap style={{ marginBottom: 8 }}>
                            <Tag color="blue" style={{ borderRadius: 999 }}>
                              {item.role}
                            </Tag>
                            {item.course ? (
                              <Tag style={{ borderRadius: 999 }}>{item.course}</Tag>
                            ) : null}
                          </Space>

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 12,
                            }}
                          >
                            <Text
                              type="secondary"
                              ellipsis
                              style={{ maxWidth: 180, fontSize: 13 }}
                            >
                              {item.lastMessage}
                            </Text>
                            {item.unread > 0 ? (
                              <Badge count={item.unread} />
                            ) : item.status === 'Online' ? (
                              <span
                                style={{
                                  width: 10,
                                  height: 10,
                                  borderRadius: '50%',
                                  background: '#52c41a',
                                  display: 'inline-block',
                                }}
                              />
                            ) : null}
                          </div>
                        </div>
                      }
                    />
                  </List.Item>
                );
              }}
            />
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              background:
                'radial-gradient(circle at top, rgba(255,255,255,1) 0%, rgba(246,248,252,1) 100%)',
            }}
          >
            {selectedConversation ? (
              <>
                <div
                  style={{
                    padding: '18px 24px',
                    borderBottom: `1px solid ${token.colorBorderSecondary}`,
                    background: 'rgba(255,255,255,0.86)',
                    backdropFilter: 'blur(8px)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 16,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <Badge dot={selectedConversation.status === 'Online'}>
                      <Avatar
                        size={52}
                        icon={<UserOutlined />}
                        style={{
                          backgroundColor: token.colorPrimary,
                          color: '#fff',
                        }}
                      />
                    </Badge>
                    <div>
                      <Title level={4} style={{ margin: 0 }}>
                        {selectedConversation.name}
                      </Title>
                      <Space wrap size={8} style={{ marginTop: 4 }}>
                        <Text type="secondary">{selectedConversation.role}</Text>
                        {selectedConversation.course ? (
                          <Text type="secondary">• {selectedConversation.course}</Text>
                        ) : null}
                        <Text type="secondary">
                          •{' '}
                          {selectedConversation.status === 'Online'
                            ? 'Active now'
                            : selectedConversation.status}
                        </Text>
                      </Space>
                    </div>
                  </div>

                  <Tag
                    color={statusColorMap[selectedConversation.status]}
                    style={{ borderRadius: 999, padding: '4px 12px' }}
                  >
                    {selectedConversation.status}
                  </Tag>
                </div>

                <div
                  style={{
                    flex: 1,
                    padding: 28,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 18,
                  }}
                >
                  {selectedConversation.messages.map((message) => {
                    const isMine = message.sender === 'me';

                    return (
                      <div
                        key={message.id}
                        style={{
                          display: 'flex',
                          justifyContent: isMine ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            maxWidth: '68%',
                            padding: '14px 16px',
                            borderRadius: isMine
                              ? '22px 22px 8px 22px'
                              : '22px 22px 22px 8px',
                            background: isMine
                              ? `linear-gradient(180deg, ${token.colorPrimary} 0%, ${token.colorPrimaryActive} 100%)`
                              : '#ffffff',
                            color: isMine ? '#fff' : token.colorText,
                            boxShadow: token.boxShadowTertiary,
                            border: isMine
                              ? 'none'
                              : `1px solid ${token.colorBorderSecondary}`,
                          }}
                        >
                          {message.text ? (
                            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                              {message.text}
                            </div>
                          ) : null}

                          {message.attachmentName ? (
                            <div
                              style={{
                                marginTop: message.text ? 12 : 0,
                                padding: '10px 12px',
                                borderRadius: 14,
                                background: isMine
                                  ? 'rgba(255,255,255,0.16)'
                                  : token.colorFillAlter,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                              }}
                            >
                              <FilePdfOutlined
                                style={{
                                  fontSize: 18,
                                  color: isMine ? '#fff' : token.colorError,
                                }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: 13,
                                    fontWeight: 600,
                                    color: isMine ? '#fff' : token.colorText,
                                  }}
                                >
                                  {message.attachmentName}
                                </div>
                                <div style={{ fontSize: 12, opacity: 0.8 }}>
                                  PDF attachment
                                </div>
                              </div>
                            </div>
                          ) : null}

                          <div
                            style={{
                              marginTop: 8,
                              fontSize: 12,
                              opacity: 0.82,
                              display: 'flex',
                              justifyContent: 'flex-end',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <span>{message.time}</span>
                            {isMine ? (
                              <CheckCircleTwoTone twoToneColor="#ffffff" />
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div
                  style={{
                    padding: 18,
                    borderTop: `1px solid ${token.colorBorderSecondary}`,
                    background: 'rgba(255,255,255,0.92)',
                    backdropFilter: 'blur(8px)',
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf"
                    style={{ display: 'none' }}
                    onChange={handleFileChange}
                  />

                  <div
                    style={{
                      border: `1px solid ${token.colorBorderSecondary}`,
                      borderRadius: 22,
                      padding: 14,
                      background: '#fff',
                      boxShadow: token.boxShadowTertiary,
                    }}
                  >
                    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Space wrap>
                          <Button
                            shape="round"
                            icon={<PaperClipOutlined />}
                            onClick={handleAttachClick}
                          >
                            Attach PDF
                          </Button>
                          <Tag icon={<ClockCircleOutlined />} style={{ borderRadius: 999 }}>
                            Demo only
                          </Tag>
                        </Space>
                      </div>

                      {selectedFile ? (
                        <div
                          style={{
                            padding: 12,
                            border: `1px solid ${token.colorBorderSecondary}`,
                            borderRadius: 14,
                            background: token.colorBgLayout,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 12,
                          }}
                        >
                          <Space>
                            <FilePdfOutlined style={{ color: token.colorError }} />
                            <Text>
                              Selected file: <Text strong>{selectedFile.name}</Text>
                            </Text>
                          </Space>
                          <Button
                            size="small"
                            shape="round"
                            icon={<CloseOutlined />}
                            onClick={handleRemoveFile}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : null}

                      <TextArea
                        rows={3}
                        placeholder="Write a message..."
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        style={{
                          borderRadius: 16,
                          resize: 'none',
                        }}
                      />

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'flex-end',
                        }}
                      >
                        <Button
                          type="primary"
                          size="large"
                          shape="round"
                          icon={<SendOutlined />}
                          onClick={handleSend}
                        >
                          Send
                        </Button>
                      </div>
                    </Space>
                  </div>
                </div>
              </>
            ) : (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: token.colorBgContainer,
                }}
              >
                <Empty description="Select a conversation to preview messages" />
              </div>
            )}
          </div>
        </div>
      </Card>
    </PageContainer>
  );
};

export default MessagesPage;